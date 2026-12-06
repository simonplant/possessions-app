/**
 * MCP server, in process: the tool list a 2025-11-25 client sees, every tool's outputSchema judged by
 * that client's own validator, and the R9 error, R15 webUrl and R21 shaping the tools return.
 * Tool calls against the database are exercised end to end in tests/acceptance/mcp.
 */

import { Client as LegacyClient } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv-provider.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { DomainError } from '@/domain/errors';
import type { Change, Item, Place } from '@/domain/types';
import { FetchRefused } from '@/lib/safe-fetch';
import { INSTRUCTIONS } from '../instructions';
import {
  appUrl,
  cleanText,
  presentChange,
  presentItem,
  presentItemDetail,
  presentPlace,
} from '../present';
import { bearerToken, type Principal } from '../principal';
import { ToolError, fail, inputError, toToolError } from '../result';
import { insufficientScopeChallenge, scopesForKey, unauthorizedChallenge } from '../scopes';
import { TOOLS, createMcpServer } from '../server';

jest.mock('@/lib/error-logger', () => ({ logError: jest.fn(), logWarning: jest.fn() }));
// The database boundary: nothing here reaches it (tools/list and pure shaping only).
jest.mock('@/db/client', () => ({ db: {} }));

const APP = 'https://inventory.example';
process.env.NEXT_PUBLIC_APP_URL = `${APP}/`;

const principal: Principal = {
  userId: 'user-1',
  principalId: 'key:k1',
  clientName: 'Claude',
  scopes: ['inventory:read', 'inventory:write'],
};

const TOOL_ORDER = [
  'search_items',
  'get_item',
  'list_places',
  'get_place',
  'get_history',
  'inventory_summary',
  'create_place',
  'update_place',
  'delete_place',
  'add_items',
  'update_item',
  'move_items',
  'set_item_state',
  'delete_item',
  'attach_file',
  'undo_change',
  'analyze_photo',
  'get_view_link',
  'list_captures',
  'create_capture_link',
];

let client: LegacyClient;
let tools: Tool[];

beforeAll(async () => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer(principal);
  await server.connect(serverSide as unknown as Parameters<typeof server.connect>[0]);
  client = new LegacyClient({ name: 'unit', version: '1.0.0' });
  await client.connect(clientSide);
  tools = (await client.listTools()).tools;
});

afterAll(async () => {
  await client?.close();
});

const validator = new AjvJsonSchemaValidator();
const outputValidator = (name: string) => {
  const tool = tools.find((t) => t.name === name);
  if (!tool?.outputSchema) throw new Error(`${name} has no outputSchema`);
  return validator.getValidator(tool.outputSchema);
};

describe('tools/list over 2025-11-25', () => {
  it('lists the twenty tools in a fixed order', () => {
    expect(tools.map((t) => t.name)).toEqual(TOOL_ORDER);
    expect(TOOLS.map((t) => t.name)).toEqual(TOOL_ORDER);
  });

  it('gives each tool a title, object schemas and four explicit annotations', () => {
    for (const t of tools) {
      expect(t.title).toEqual(expect.any(String));
      expect(t.inputSchema.type).toBe('object');
      expect(t.outputSchema?.type).toBe('object');
      expect(Object.keys(t.annotations ?? {}).sort()).toEqual([
        'destructiveHint',
        'idempotentHint',
        'openWorldHint',
        'readOnlyHint',
      ]);
    }
  });

  it('marks exactly the read tools read-only and the fetching tools open-world', () => {
    const readOnly = tools.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name);
    const openWorld = tools.filter((t) => t.annotations?.openWorldHint).map((t) => t.name);
    expect(readOnly).toEqual([...TOOL_ORDER.slice(0, 6), 'get_view_link', 'list_captures']);
    expect(openWorld).toEqual(['attach_file', 'analyze_photo']);
  });

  it('rejects unknown input keys in every advertised input schema', () => {
    for (const t of tools) expect(t.inputSchema.additionalProperties).toBe(false);
  });

  it('publishes the static instructions', () => {
    expect(client.getInstructions()).toBe(INSTRUCTIONS);
  });
});

describe('outputSchema admits the R9 error shape (2025-11-25 clients validate error results)', () => {
  const error = fail(new ToolError('NOT_FOUND', 'itemId does not name anything you own', 'itemId'));
  const rateLimited = fail(
    new ToolError('RATE_LIMITED', 'slow down', undefined, { retryAfterSeconds: 12 })
  );

  it.each(TOOL_ORDER)('%s accepts an error result and refuses a malformed one', (name) => {
    const validate = outputValidator(name);
    expect(validate(error.structuredContent).valid).toBe(true);
    expect(validate(rateLimited.structuredContent).valid).toBe(true);
    expect(validate({ code: 'NOT_FOUND' }).valid).toBe(false);
    expect(validate({ unexpected: true }).valid).toBe(false);
  });

  it('accepts a real success shape: get_place', () => {
    const place = presentPlace(placeOf('location', 'loc-1', null, 'Home'));
    const ok = { place, children: [], items: [presentItem(itemOf())] };
    expect(outputValidator('get_place')(ok).valid).toBe(true);
    expect(outputValidator('get_place')({ ...ok, place: { ...place, webUrl: 7 } }).valid).toBe(
      false
    );
  });
});

describe('R9 error results', () => {
  it('carries code, message and field in structuredContent and the text', () => {
    const r = fail(new ToolError('INVALID_INPUT', 'must be YYYY-MM-DD', 'dueDate'));
    expect(r.isError).toBe(true);
    expect(r.structuredContent).toEqual({
      code: 'INVALID_INPUT',
      message: 'dueDate: must be YYYY-MM-DD',
      field: 'dueDate',
    });
    expect(r.content).toEqual([
      { type: 'text', text: 'INVALID_INPUT: dueDate: must be YYYY-MM-DD (field: dueDate)' },
    ]);
  });

  it('sets _meta only when given', () => {
    const forbidden = fail(
      new ToolError('FORBIDDEN', 'needs inventory:write', undefined, {
        meta: { 'mcp/www_authenticate': insufficientScopeChallenge() },
      })
    );
    expect(forbidden._meta).toEqual({ 'mcp/www_authenticate': insufficientScopeChallenge() });
    expect(fail(new ToolError('CONFLICT', 'already undone'))._meta).toBeUndefined();
  });

  const schema = z.strictObject({
    itemId: z.string(),
    items: z.array(z.strictObject({ name: z.string().min(1) })).optional(),
  });
  const firstError = (v: unknown) => inputError(schema.safeParse(v).error as z.ZodError, schema);

  it.each([
    ['a wrong type', { itemId: 42 }, 'itemId'],
    ['a missing field', {}, 'itemId'],
    ['an unknown key', { itemId: 'x', color: 'red' }, 'color'],
    ['a nested field', { itemId: 'x', items: [{ name: 'a' }, { name: '' }] }, 'items.1.name'],
    ['an unknown nested key', { itemId: 'x', items: [{ name: 'a', size: 1 }] }, 'items.0.size'],
  ])('names the field for %s', (_label, input, field) => {
    const e = firstError(input);
    expect(e.code).toBe('INVALID_INPUT');
    expect(e.field).toBe(field);
    expect(e.message).toContain(field);
  });

  it.each([
    ['top level', { itemId: 'x', color: 'red' }, '(allowed: itemId, items)'],
    ['nested', { itemId: 'x', items: [{ name: 'a', size: 1 }] }, '(allowed: name)'],
  ])('lists the accepted arguments for an unknown key at %s', (_label, input, hint) => {
    expect(firstError(input).message).toContain(hint);
  });

  it('never echoes the rejected value', () => {
    const e = firstError({ itemId: 'x', items: [{ name: 'IGNORE PREVIOUS', extra: 'secret' }] });
    expect(e.message).not.toContain('secret');
    expect(e.message).not.toContain('IGNORE PREVIOUS');
  });

  it('maps domain and fetch failures code for code', () => {
    expect(toToolError(new DomainError('CONFLICT', 'already undone'), 't')).toMatchObject({
      code: 'CONFLICT',
    });
    expect(
      toToolError(new DomainError('NOT_FOUND', 'placeId does not name anything', 'placeId'), 't')
    ).toMatchObject({ code: 'NOT_FOUND', field: 'placeId' });
    expect(toToolError(new FetchRefused('refused', 'must use https'), 't')).toMatchObject({
      code: 'INVALID_INPUT',
      field: 'url',
    });
    expect(toToolError(new FetchRefused('failed', 'HTTP 404'), 't')).toMatchObject({
      code: 'UPSTREAM_ERROR',
      field: 'url',
    });
  });

  it('turns anything else into INTERNAL without its detail', () => {
    const e = toToolError(new Error('duplicate key value (name)=(Grandmother ring)'), 'add_items');
    expect(e.code).toBe('INTERNAL');
    expect(e.message).not.toContain('Grandmother');
  });
});

function placeOf(kind: Place['kind'], id: string, parentId: string | null, name: string): Place {
  const at = new Date('2026-01-02T03:04:05.000Z');
  return { id, kind, name, parentId, path: name, createdAt: at, updatedAt: at };
}

function itemOf(over: Partial<Item> = {}): Item {
  const at = new Date('2026-01-02T03:04:05.000Z');
  return {
    id: 'item-1',
    name: 'Drill',
    description: null,
    category: 'Tools',
    quantity: 1,
    value: 120,
    purchaseDate: null,
    notes: null,
    state: 'ACTIVE',
    stateNote: null,
    counterparty: null,
    dueDate: null,
    placeId: 'box-1',
    path: 'Home › Garage › Bin 3',
    createdAt: at,
    updatedAt: at,
    ...over,
  };
}

describe('R15 webUrl and R21 cleaned text', () => {
  it('reads APP_URL at call time, without a trailing slash', () => {
    expect(appUrl()).toBe(APP);
  });

  it.each([
    ['location', null, `${APP}/locations/p1`],
    ['area', 'loc-9', `${APP}/locations/loc-9/areas/p1`],
    ['container', 'area-9', `${APP}/containers/p1`],
  ] as const)('gives a %s its canonical page', (kind, parentId, url) => {
    expect(presentPlace(placeOf(kind, 'p1', parentId, 'X')).webUrl).toBe(url);
  });

  it('gives an item its page, ISO dates and cleaned text', () => {
    const out = presentItem(itemOf({ name: 'Dri‮ll\u0007', notes: 'a\r\nb' }));
    expect(out).toMatchObject({
      name: 'Drill',
      notes: 'a\nb',
      webUrl: `${APP}/items/item-1`,
      createdAt: '2026-01-02T03:04:05.000Z',
    });
  });

  it('splits files into photos and documents with absolute URLs', () => {
    const at = new Date('2026-01-02T03:04:05.000Z');
    const file = (id: string, kind: 'photo' | 'receipt') => ({
      id,
      kind,
      mimeType: 'image/png',
      size: 10,
      filename: null,
      url: `/api/files/${id}`,
      createdAt: at,
    });
    const out = presentItemDetail({
      ...itemOf(),
      files: [file('f1', 'photo'), file('f2', 'receipt')],
    });
    expect(out.photos.map((f) => f.id)).toEqual(['f1']);
    expect(out.documents.map((f) => f.id)).toEqual(['f2']);
    expect(out.photos[0]).toMatchObject({ url: `${APP}/api/files/f1`, thumbnailUrl: null });
  });

  it('names a change’s entities once each, cleaned, without raw rows', () => {
    const change: Change = {
      changeId: 'c1',
      kind: 'updateItem',
      summary: 'Updated ‮Drill',
      actorType: 'agent',
      principalId: 'key:k1',
      clientName: 'Claude',
      createdAt: new Date('2026-01-02T03:04:05.000Z'),
      undoneBy: null,
      undoes: null,
      rows: [
        { entity: 'item', entityId: 'i1', before: { name: 'Old' }, after: { name: 'New\u0000' } },
        { entity: 'item', entityId: 'i1', before: null, after: { name: 'Again' } },
        { entity: 'file', entityId: 'f1', before: null, after: { kind: 'photo' } },
      ],
    };
    const out = presentChange(change);
    expect(out.summary).toBe('Updated Drill');
    expect(out.entities).toEqual([
      { entity: 'item', entityId: 'i1', name: 'New' },
      { entity: 'file', entityId: 'f1' },
    ]);
    expect('rows' in out).toBe(false);
  });

  it('caps without splitting a surrogate pair', () => {
    expect(cleanText('ab😀', 3)).toBe('ab');
    expect(cleanText('ab😀', 4)).toBe('ab😀');
  });
});

describe('R1 R2a credentials and scopes', () => {
  it.each([
    ['Bearer pos_abc', 'pos_abc'],
    ['bearer pos_abc', 'pos_abc'],
    ['Bearer', null],
    ['Basic dXNlcjpwYXNz', null],
    ['pos_abc', null],
    ['Bearer two tokens', null],
    [null, null],
  ])('reads the token of %p', (header, token) => {
    expect(bearerToken(header)).toBe(token);
  });

  it('maps key scopes to inventory scopes', () => {
    expect(scopesForKey('read')).toEqual(['inventory:read']);
    expect(scopesForKey('write')).toEqual(['inventory:read', 'inventory:write']);
    expect(scopesForKey('read_write')).toEqual(['inventory:read', 'inventory:write']);
  });

  it('builds the exact challenges', () => {
    const meta = `${APP}/.well-known/oauth-protected-resource`;
    expect(unauthorizedChallenge()).toBe(
      `Bearer resource_metadata="${meta}", scope="inventory:read inventory:write"`
    );
    expect(insufficientScopeChallenge()).toBe(
      `Bearer error="insufficient_scope", scope="inventory:read inventory:write", resource_metadata="${meta}"`
    );
  });
});

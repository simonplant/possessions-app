import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { InprocAgent, boot } from '../../support/inproc-mcp';
import { allHistory, contentText, type ItemOut, type ToolName } from '../../support/mcp';
import { withTestSql } from '../../support/sql';

// plan-w3.md, Untrusted text: input strings containing U+0000 are INVALID_INPUT naming the field
// (Postgres cannot store them); nothing is written. The web route PATCH /api/items/:id is called in process
// with an Auth.js session cookie, as in r7-thumbnail.test.ts.

let current = new Headers();
jest.mock('next/headers', () => {
  const actual = jest.requireActual('next/headers');
  const cookieJar = () => {
    const pairs = (current.get('cookie') ?? '')
      .split(';')
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)] as const);
    return {
      get: (name: string) => {
        const hit = pairs.find(([k]) => k === name);
        return hit ? { name, value: hit[1] } : undefined;
      },
      getAll: () => pairs.map(([name, value]) => ({ name, value })),
      has: (name: string) => pairs.some(([k]) => k === name),
      set: () => undefined,
      delete: () => undefined,
    };
  };
  return { ...actual, headers: async () => current, cookies: async () => cookieJar() };
});

const APP = 'https://inventory.inproc.example';
const SECRET = 'inproc-nul-input-secret-0123456789abcdef';
const NUL = 'a\u0000b';

type ItemRoute = {
  PATCH: (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
};
let item: ItemRoute;
let agent: InprocAgent;
let itemId: string;
let locationId: string;

beforeAll(async () => {
  process.env.AUTH_SECRET = SECRET;
  await boot({ NEXT_PUBLIC_APP_URL: APP, MCP_RATE_LIMIT_PER_MINUTE: '100000' });
  item = (await import('@/app/api/items/[id]/route')) as unknown as ItemRoute;
  agent = await InprocAgent.connect();
  locationId = (
    await agent.ok<{ place: { id: string } }>('create_place', { kind: 'location', name: 'Home' })
  ).place.id;
  itemId = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Kept' }] }))
    .items[0].id;
});
afterAll(async () => {
  await agent?.close();
});

const state = async () => ({
  changes: (await allHistory(agent)).length,
  items: (await agent.ok<{ items: ItemOut[] }>('search_items', { limit: 100 })).items.map(
    (i) => `${i.id} ${i.name} ${String(i.description ?? '')}`
  ),
});

type Case = [label: string, tool: ToolName, args: () => Record<string, unknown>, field: string];
const cases: Case[] = [
  ['add_items name', 'add_items', () => ({ items: [{ name: NUL }] }), 'items.0.name'],
  [
    'add_items second item description',
    'add_items',
    () => ({ items: [{ name: 'Fine' }, { name: 'Also fine', description: NUL }] }),
    'items.1.description',
  ],
  ['update_item name', 'update_item', () => ({ itemId, name: NUL }), 'name'],
  ['update_item notes', 'update_item', () => ({ itemId, notes: NUL }), 'notes'],
  ['create_place name', 'create_place', () => ({ kind: 'location', name: NUL }), 'name'],
  [
    'create_place area name',
    'create_place',
    () => ({ kind: 'area', name: NUL, parentId: locationId }),
    'name',
  ],
];

describe('R21 a string holding U+0000 is INVALID_INPUT naming the field; nothing written', () => {
  test.each(cases)('%s', async (label, tool, args, field) => {
    const before = await state();
    const e = await agent.err(tool, args());
    expect({ label, code: e.code, field: e.field, named: e.message.includes(field) }).toEqual({
      label,
      code: 'INVALID_INPUT',
      field,
      named: true,
    });
    expect(contentText(e.raw)).toContain('INVALID_INPUT');
    expect({ label, ...(await state()) }).toEqual({ label, ...before });
  });
});

async function cookieFor(userId: string) {
  const token = { sub: userId, id: userId, email: `${userId}@example.test`, name: 'Inproc' };
  const parts: string[] = [];
  for (const name of ['authjs.session-token', '__Secure-authjs.session-token']) {
    parts.push(`${name}=${await encode({ token, secret: SECRET, salt: name })}`);
  }
  return parts.join('; ');
}

// inferred: the web route maps the same refusal to 400 `{ error, code, field }` (CLAUDE.md, withAuth
// maps a thrown DomainError to 400/404/409).
test('R21 PATCH /api/items/:id with U+0000 in name → 400 naming name; nothing written', async () => {
  const before = await state();
  const req = new NextRequest(new URL(`/api/items/${itemId}`, APP), {
    method: 'PATCH',
    headers: { cookie: await cookieFor(agent.userId), 'content-type': 'application/json' },
    body: JSON.stringify({ name: NUL }),
  });
  current = new Headers(req.headers);
  const res = await item.PATCH(req, { params: Promise.resolve({ id: itemId }) });
  const body = (await res.json()) as { field?: string };
  expect({ status: res.status, field: body.field }).toEqual({ status: 400, field: 'name' });
  expect(await state()).toEqual(before);
});

// plan-w3.md, Untrusted text: U+0000 is refused in the API-key routes too (POST /api/api-keys → 400).
describe('R21 POST /api/api-keys', () => {
  type KeysRoute = { POST: (req: Request) => Promise<Response> };
  let keys: KeysRoute;
  beforeAll(async () => {
    keys = (await import('@/app/api/api-keys/route')) as unknown as KeysRoute;
  });

  const keyNames = () =>
    withTestSql(async (sql) =>
      (
        await sql<{ name: string }[]>`select name from api_keys where user_id = ${agent.userId}`
      ).map((r) => r.name)
    );
  const post = async (name: string) => {
    const req = new NextRequest(new URL('/api/api-keys', APP), {
      method: 'POST',
      headers: { cookie: await cookieFor(agent.userId), 'content-type': 'application/json' },
      body: JSON.stringify({ name, scope: 'read' }),
    });
    current = new Headers(req.headers);
    return keys.POST(req);
  };

  test('control: the same body without U+0000 → 201 and a key named as sent', async () => {
    const res = await post('Plain key');
    expect({ status: res.status, named: (await keyNames()).includes('Plain key') }).toEqual({
      status: 201,
      named: true,
    });
  });

  test('R21 a name holding U+0000 → 400; no key created', async () => {
    const before = await keyNames();
    const res = await post(`Bad${String.fromCodePoint(0)}key`);
    expect(res.status).toBe(400);
    expect(await keyNames()).toEqual(before);
  });

  // inferred: the 400 names the field, as the domain's INVALID_INPUT does.
  test('R21 that 400 names name', async () => {
    const res = await post(`x${String.fromCodePoint(0)}`);
    const body = (await res.json()) as { error?: string; field?: string };
    expect({ status: res.status, field: body.field }).toEqual({ status: 400, field: 'name' });
  });
});

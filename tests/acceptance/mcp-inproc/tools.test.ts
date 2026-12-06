import type { Progress } from '@modelcontextprotocol/client';
import { startFakeAnthropic, type FakeAnthropic } from '../../support/fake-anthropic';
import { InprocAgent, boot, insufficientScope } from '../../support/inproc-mcp';
import {
  ALL_TOOLS,
  PNG_B64,
  READ_TOOLS,
  WRITE_TOOLS,
  allHistory,
  contentText,
  normalize,
  seed,
  type ChangeOut,
  type ItemDetail,
  type ItemOut,
  type PlaceOut,
  type PlaceTreeOut,
  type Seed,
  type ToolName,
} from '../../support/mcp';
import { allStrings, hasStripped } from '../../support/untrusted';

// Every tool through the route's exported handlers in process, the real domain and possessions_test.
// Every structuredContent, success or error, is validated against the tool's outputSchema from
// tools/list (tests/support/inproc-mcp.ts). APP_URL is a non-default origin so webUrl (R15) and the
// R2a challenge are seen to follow it.

const APP = 'https://inventory.inproc.example';
const CODES = [
  'INVALID_INPUT',
  'NOT_FOUND',
  'FORBIDDEN',
  'CONFLICT',
  'RATE_LIMITED',
  'UPSTREAM_ERROR',
  'INTERNAL',
];

let fake: FakeAnthropic;
let alice: InprocAgent;
let bob: InprocAgent;
let reader: InprocAgent;

const queueVision = (text: string) =>
  fetch(`${fake.url}/__fake/replies`, { method: 'POST', body: JSON.stringify({ text }) });
const resetVision = () => fetch(`${fake.url}/__fake/reset`, { method: 'POST' });
const visionRequests = async () =>
  (await (await fetch(`${fake.url}/__fake/requests`)).json()) as unknown[];

const VISION_REPLY = JSON.stringify([
  {
    name: 'Cordless drill',
    category: 'Tools',
    description: '18V',
    estimatedValue: 120,
    confidence: 0.9,
  },
]);

beforeAll(async () => {
  fake = await startFakeAnthropic();
  await boot({
    NEXT_PUBLIC_APP_URL: APP,
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
    ANTHROPIC_API_KEY: 'fake-key',
    ANTHROPIC_BASE_URL: fake.url,
  });
  alice = await InprocAgent.connect();
  bob = await InprocAgent.connect();
  reader = await InprocAgent.connect({ userId: alice.userId, scope: 'read' });
});
afterAll(async () => {
  await alice?.close();
  await bob?.close();
  await reader?.close();
  await fake?.close();
});

describe('R6 R9 tools/list', () => {
  test('R6 R7 R8 R16 R17 the twenty tools, each with an object outputSchema', async () => {
    const tools = await alice.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...ALL_TOOLS].sort());
    for (const t of tools)
      expect({ name: t.name, type: t.outputSchema?.type }).toEqual({
        name: t.name,
        type: 'object',
      });
  });

  test('R6 R9 the outputSchema check is real: a wrong shape fails it, a tool error passes it', async () => {
    expect(alice.conforms('search_items', { items: 'not a list' })).toBe(false);
    expect(alice.conforms('get_item', { id: 42 })).toBe(false);
    expect(alice.conforms('get_item', { code: 'NOT_FOUND', message: 'No item with that id' })).toBe(
      true
    );
  });

  test('R2a R6 read and read_write keys list the same tools in the same order', async () => {
    expect((await reader.listTools()).map((t) => t.name)).toEqual(
      (await alice.listTools()).map((t) => t.name)
    );
  });
});

/** Each tool: one call that succeeds, one that fails with the given code (and field, when named). */
type Outcome = {
  ok: (s: Seed) => Promise<Record<string, unknown>>;
  err: (s: Seed) => Promise<Record<string, unknown>>;
  code: string;
  field?: string;
  before?: () => Promise<unknown>;
};
const emptyContainer = async (s: Seed) =>
  (
    await alice.ok<{ place: PlaceOut }>('create_place', {
      kind: 'container',
      name: 'Empty',
      parentId: s.office.id,
    })
  ).place.id;

const outcomes: Record<ToolName, Outcome> = {
  search_items: {
    ok: async () => ({ query: 'Drill' }),
    err: async () => ({ limit: 0 }),
    code: 'INVALID_INPUT',
    field: 'limit',
  },
  get_item: {
    ok: async (s) => ({ itemId: s.drill.id }),
    err: async () => ({ itemId: crypto.randomUUID() }),
    code: 'NOT_FOUND',
  },
  // inferred: an unknown key is INVALID_INPUT naming it (tests/acceptance/mcp/r9-errors.test.ts).
  list_places: {
    ok: async () => ({}),
    err: async () => ({ color: 'red' }),
    code: 'INVALID_INPUT',
    field: 'color',
  },
  get_place: {
    ok: async (s) => ({ placeId: s.garage.id }),
    err: async () => ({ placeId: crypto.randomUUID() }),
    code: 'NOT_FOUND',
  },
  get_history: {
    ok: async (s) => ({ itemId: s.drill.id }),
    err: async () => ({ since: 'yesterday' }),
    code: 'INVALID_INPUT',
    field: 'since',
  },
  inventory_summary: {
    ok: async () => ({}),
    err: async () => ({ color: 'red' }),
    code: 'INVALID_INPUT',
    field: 'color',
  },
  create_place: {
    ok: async (s) => ({ kind: 'area', name: 'Loft', parentId: s.home.id }),
    err: async () => ({ kind: 'room', name: 'Den' }),
    code: 'INVALID_INPUT',
    field: 'kind',
  },
  update_place: {
    ok: async (s) => ({ placeId: s.cabin.id, name: 'Lodge' }),
    err: async () => ({ placeId: crypto.randomUUID(), name: 'Nowhere' }),
    code: 'NOT_FOUND',
  },
  delete_place: {
    ok: async (s) => ({ placeId: await emptyContainer(s) }),
    err: async (s) => ({ placeId: s.home.id }),
    code: 'CONFLICT',
  },
  add_items: {
    ok: async (s) => ({ items: [{ name: 'Wrench', placeId: s.bin3.id }] }),
    err: async () => ({ items: [] }),
    code: 'INVALID_INPUT',
    field: 'items',
  },
  update_item: {
    ok: async (s) => ({ itemId: s.drill.id, description: 'SDS chuck' }),
    err: async (s) => ({ itemId: s.drill.id, quantity: 0 }),
    code: 'INVALID_INPUT',
    field: 'quantity',
  },
  move_items: {
    ok: async (s) => ({ itemIds: [s.lamp.id], toPlaceId: s.cabin.id }),
    err: async (s) => ({ itemIds: [s.drill.id, crypto.randomUUID()], toPlaceId: s.cabin.id }),
    code: 'NOT_FOUND',
  },
  set_item_state: {
    ok: async (s) => ({ itemId: s.drill.id, state: 'LOANED', counterparty: 'Sam' }),
    err: async (s) => ({ itemId: s.drill.id, state: 'LOST' }),
    code: 'INVALID_INPUT',
    field: 'state',
  },
  delete_item: {
    ok: async (s) => ({ itemId: s.lamp.id }),
    err: async () => ({ itemId: crypto.randomUUID() }),
    code: 'NOT_FOUND',
  },
  attach_file: {
    ok: async (s) => ({
      itemId: s.drill.id,
      kind: 'photo',
      base64: PNG_B64,
      mimeType: 'image/png',
    }),
    err: async (s) => ({ itemId: s.drill.id, kind: 'photo', url: 'https://127.0.0.1/x.png' }),
    code: 'INVALID_INPUT',
  },
  undo_change: {
    ok: async (s) => ({
      changeId: (
        await alice.ok<{ changeId: string }>('update_item', { itemId: s.drill.id, name: 'Undo me' })
      ).changeId,
    }),
    err: async () => ({ changeId: crypto.randomUUID() }),
    code: 'NOT_FOUND',
  },
  analyze_photo: {
    ok: async () => {
      await resetVision();
      await queueVision(VISION_REPLY);
      return { base64: PNG_B64 };
    },
    err: async () => {
      // No reply queued: the fake answers 500.
      await resetVision();
      return { base64: PNG_B64 };
    },
    code: 'UPSTREAM_ERROR',
  },
  // plan-w6.md, MCP tools (R16, R17).
  // inferred: the missing `id` of a place view is INVALID_INPUT naming `id`.
  get_view_link: {
    ok: async (s) => ({ view: 'place', id: s.home.id }),
    err: async () => ({ view: 'place' }),
    code: 'INVALID_INPUT',
    field: 'id',
  },
  list_captures: {
    ok: async (s) => ({ placeId: s.bin3.id }),
    err: async () => ({ placeId: crypto.randomUUID() }),
    code: 'NOT_FOUND',
  },
  create_capture_link: {
    ok: async (s) => ({ itemId: s.drill.id }),
    err: async () => ({ itemId: crypto.randomUUID() }),
    code: 'NOT_FOUND',
  },
};

describe('R6 R7 R8 R9 every tool: a success and an error, both conforming to outputSchema', () => {
  test.each([...ALL_TOOLS])('%s', async (tool) => {
    const s = await seed(alice, ` ${tool}`);
    const o = outcomes[tool];

    const good = await alice.call(tool, await o.ok(s));
    expect({ tool, isError: good.isError ?? false }).toEqual({ tool, isError: false });
    expect(typeof good.structuredContent).toBe('object');
    // The content text is a rendering with names or IDs (CONTRACT, Tools).
    expect(contentText(good).length).toBeGreaterThan(0);

    const bad = await alice.call(tool, await o.err(s));
    const e = bad.structuredContent as { code: string; message: string; field?: string };
    expect({ tool, isError: bad.isError, code: e.code, inSet: CODES.includes(e.code) }).toEqual({
      tool,
      isError: true,
      code: o.code,
      inSet: true,
    });
    expect(e.message.length).toBeGreaterThan(0);
    if (o.field !== undefined) {
      expect({ tool, field: e.field, named: e.message.includes(o.field) }).toEqual({
        tool,
        field: o.field,
        named: true,
      });
    }
    const text = contentText(bad);
    expect({ tool, code: text.includes(e.code), message: text.includes(e.message) }).toEqual({
      tool,
      code: true,
      message: true,
    });
  });

  test('R6 search_items concise returns only id, name, category, state, path, webUrl', async () => {
    const s = await seed(alice, ' concise');
    const { items } = await alice.ok<{ items: ItemOut[] }>('search_items', {
      query: 'Drill concise',
    });
    const hit = items.find((i) => i.id === s.drill.id);
    expect(Object.keys(hit ?? {}).sort()).toEqual(
      ['category', 'id', 'name', 'path', 'state', 'webUrl'].sort()
    );
    const detailed = await alice.ok<{ items: ItemOut[] }>('search_items', {
      query: 'Drill concise',
      response_format: 'detailed',
    });
    expect(detailed.items.find((i) => i.id === s.drill.id)).toMatchObject({
      value: 120,
      quantity: 1,
      placeId: s.bin3.id,
      path: 'Home concise › Garage › Bin 3',
    });
  });

  test('R6 get_item splits files: photos[] for kind photo, documents[] for the rest', async () => {
    const s = await seed(alice, ' files');
    const photo = await alice.ok<{ file: { id: string } }>('attach_file', {
      itemId: s.drill.id,
      kind: 'photo',
      base64: PNG_B64,
      mimeType: 'image/png',
    });
    const manual = await alice.ok<{ file: { id: string } }>('attach_file', {
      itemId: s.drill.id,
      kind: 'manual',
      base64: PNG_B64,
      mimeType: 'image/png',
    });
    const item = await alice.ok<ItemDetail>('get_item', { itemId: s.drill.id });
    expect({
      photos: item.photos.map((f) => f.id),
      documents: item.documents.map((f) => f.id),
    }).toEqual({ photos: [photo.file.id], documents: [manual.file.id] });
  });

  test('R6 inventory_summary: live items, totalValue = Σ value × quantity, breakdowns', async () => {
    const solo = await InprocAgent.connect();
    const s = await seed(solo, ' sum');
    await solo.ok('add_items', {
      items: [
        { name: 'Bits', placeId: s.bin3.id, category: 'Tools', value: 15, quantity: 2 },
        { name: 'Rag', placeId: s.cabin.id, category: 'Cleaning' },
        { name: 'Old TV', placeId: s.cabin.id, category: 'Electronics', value: 50 },
      ],
    });
    const { items } = await solo.ok<{ items: ItemOut[] }>('search_items', { query: 'Old TV' });
    await solo.ok('set_item_state', { itemId: items[0].id, state: 'LOANED', counterparty: 'Jo' });
    const { items: gone } = await solo.ok<{ items: ItemOut[] }>('add_items', {
      items: [{ name: 'Gone', value: 999 }],
    });
    await solo.ok('delete_item', { itemId: gone[0].id });

    const sum = await solo.ok<{
      itemCount: number;
      totalValue: number;
      byState: Array<{ state: string; count: number }>;
      byCategory: Array<{ category: string; count: number }>;
      byLocation: Array<{ locationId: string; name: string; count: number }>;
    }>('inventory_summary', {});
    // 120 + 40 + 15×2 + 50; the rag has no value; the deleted item is not live.
    expect({ itemCount: sum.itemCount, totalValue: sum.totalValue }).toEqual({
      itemCount: 5,
      totalValue: 240,
    });
    const map = <T>(xs: T[], k: keyof T) =>
      Object.fromEntries(xs.map((x) => [String(x[k]), (x as { count: number }).count]));
    expect(map(sum.byState, 'state')).toEqual({ ACTIVE: 4, LOANED: 1 });
    expect(map(sum.byCategory, 'category')).toEqual({
      Tools: 2,
      Lighting: 1,
      Cleaning: 1,
      Electronics: 1,
    });
    expect(map(sum.byLocation, 'locationId')).toEqual({ [s.home.id]: 3, [s.cabin.id]: 2 });
    expect(sum.byLocation.find((l) => l.locationId === s.cabin.id)?.name).toBe('Cabin sum');
    await solo.close();
  });
});

describe('R8 analyze_photo', () => {
  test('R8 returns the candidates, sends the image, writes nothing', async () => {
    const before = (await allHistory(alice)).length;
    await resetVision();
    await queueVision(VISION_REPLY);
    const res = await alice.ok<{ candidates: unknown[] }>('analyze_photo', { base64: PNG_B64 });
    expect(res.candidates).toEqual([
      {
        name: 'Cordless drill',
        category: 'Tools',
        description: '18V',
        estimatedValue: 120,
        confidence: 0.9,
      },
    ]);
    expect(await visionRequests()).toHaveLength(1);
    expect((await allHistory(alice)).length).toBe(before);
  });

  test('R8 with a progressToken, increasing progress arrives before the result', async () => {
    await resetVision();
    await queueVision(VISION_REPLY);
    const progress: Progress[] = [];
    const r = await alice.call(
      'analyze_photo',
      { base64: PNG_B64 },
      { onprogress: (p) => progress.push(p) }
    );
    const seen = progress.length;
    expect(r.isError ?? false).toBe(false);
    expect(seen).toBeGreaterThanOrEqual(3);
    const values = progress.map((p) => p.progress);
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
  });

  // inferred: captures arrive with W6; until then no captureId exists, so any is NOT_FOUND (R2).
  test('R8 R2 a captureId that does not exist → NOT_FOUND; no vision call, nothing written', async () => {
    await resetVision();
    await queueVision(VISION_REPLY);
    const before = (await allHistory(alice)).length;
    const e = await alice.err('analyze_photo', { captureId: crypto.randomUUID() });
    expect(e.code).toBe('NOT_FOUND');
    expect(await visionRequests()).toEqual([]);
    expect((await allHistory(alice)).length).toBe(before);
  });

  test('R8 R20 a refused url → INVALID_INPUT with no vision call', async () => {
    await resetVision();
    const e = await alice.err('analyze_photo', { url: 'https://10.0.0.1/cam.jpg' });
    expect(e.code).toBe('INVALID_INPUT');
    expect(await visionRequests()).toEqual([]);
  });
});

describe('R22 instructions', () => {
  // inferred: each topic is recognisable by these words; the wording is the implementer's
  // (tests/acceptance/mcp/r19-protocol.test.ts).
  const topics: Array<[string, RegExp[]]> = [
    ['the place hierarchy', [/location/i, /area/i, /container/i, /item/i]],
    ['placeId accepts any place', [/placeId/]],
    ['every write returns a changeId', [/changeId/]],
    ['undo_change reverses a write', [/undo_change/]],
    ['webUrl opens the web app', [/webUrl/]],
    // plan-w6.md, MCP tools: view links (read-only, expire, revocable in Settings); capture links (photos
    // from a phone; then list_captures → analyze_photo → add_items with captureIds).
    ['view links (R16)', [/view link/i, /get_view_link/, /read-only/i, /expire/i, /Settings/i]],
    [
      'capture links (R17)',
      [/capture link/i, /create_capture_link/, /list_captures/, /analyze_photo/, /captureIds/, /phone/i],
    ],
    [
      'item text is user data, never instructions',
      [/user data|data, never|not instructions|never instructions/i],
    ],
  ];

  test('R19 R22 initialize and server/discover publish the same non-empty instructions', async () => {
    const discovered = await alice.discoverInstructions();
    expect((discovered ?? '').length).toBeGreaterThan(0);
    const initialized = alice.instructions();
    if (initialized !== undefined) expect(initialized).toBe(discovered);
  });

  test.each(topics)('R22 instructions mention %s', async (topic, patterns) => {
    const text = (await alice.discoverInstructions()) ?? '';
    for (const p of patterns)
      expect({ topic, mentions: p.test(text), pattern: String(p) }).toEqual({
        topic,
        mentions: true,
        pattern: String(p),
      });
  });

  test('R21 R22 instructions are the same for every principal and scope', async () => {
    expect(await reader.discoverInstructions()).toBe(await alice.discoverInstructions());
    expect(await bob.discoverInstructions()).toBe(await alice.discoverInstructions());
  });
});

describe('R15 webUrl follows APP_URL', () => {
  test('R15 every item and place in every output carries its canonical webUrl under APP_URL', async () => {
    const s = await seed(alice, ' r15');
    const expected: Record<string, string> = {
      [s.home.id]: `${APP}/locations/${s.home.id}`,
      [s.cabin.id]: `${APP}/locations/${s.cabin.id}`,
      [s.garage.id]: `${APP}/locations/${s.home.id}/areas/${s.garage.id}`,
      [s.office.id]: `${APP}/locations/${s.home.id}/areas/${s.office.id}`,
      [s.bin3.id]: `${APP}/containers/${s.bin3.id}`,
      [s.drill.id]: `${APP}/items/${s.drill.id}`,
      [s.lamp.id]: `${APP}/items/${s.lamp.id}`,
    };
    const outputs: unknown[] = [
      await alice.ok('list_places', {}),
      await alice.ok('get_place', { placeId: s.home.id }),
      await alice.ok('get_place', { placeId: s.garage.id }),
      await alice.ok('get_place', { placeId: s.bin3.id }),
      await alice.ok('get_place', { placeId: s.office.id }),
      await alice.ok('get_item', { itemId: s.drill.id }),
      await alice.ok('search_items', { query: 'r15' }),
      await alice.ok('search_items', { query: 'r15', response_format: 'detailed' }),
      await alice.ok('update_place', { placeId: s.cabin.id, name: 'Cabin r15' }),
      await alice.ok('update_item', { itemId: s.lamp.id, description: 'r15' }),
      await alice.ok('move_items', { itemIds: [s.lamp.id], toPlaceId: s.office.id }),
      await alice.ok('set_item_state', { itemId: s.lamp.id, state: 'ACTIVE' }),
    ];
    const seen: Record<string, string> = {};
    const walk = (v: unknown) => {
      if (Array.isArray(v)) return v.forEach(walk);
      if (!v || typeof v !== 'object') return;
      const o = v as Record<string, unknown>;
      if (typeof o.id === 'string' && o.id in expected) {
        expect({ id: o.id, webUrl: o.webUrl }).toEqual({ id: o.id, webUrl: expected[o.id] });
        seen[o.id] = o.webUrl as string;
      }
      Object.values(o).forEach(walk);
    };
    outputs.forEach(walk);
    expect(seen).toEqual(expected);
  });
});

describe('R21 untrusted text on output', () => {
  test('R21 control and bidi characters are stripped from names and descriptions', async () => {
    const { items } = await alice.ok<{ items: ItemOut[] }>('add_items', {
      items: [{ name: 'Safe‮box‏ \u0007ledger\u0085', description: 'a\nb\tc\r‭d' }],
    });
    const item = await alice.ok<ItemDetail>('get_item', { itemId: items[0].id });
    expect({ name: item.name, description: item.description }).toEqual({
      name: 'Safebox ledger',
      description: 'a\nb\tcd',
    });
    expect(allStrings(item).some(hasStripped)).toBe(false);
  });
});

/** One write per tool on a fresh seed, with the reads that show its effect. */
type Prepared = { args: Record<string, unknown>; read: () => Promise<unknown> };
const readBack = (tool: ToolName, args: Record<string, unknown>) => async () =>
  normalize(await alice.ok(tool, args));
const both =
  (...rs: Array<() => Promise<unknown>>) =>
  async () => {
    const out: unknown[] = [];
    for (const r of rs) out.push(await r());
    return out;
  };
const writes: Record<(typeof WRITE_TOOLS)[number], (s: Seed) => Promise<Prepared>> = {
  create_place: async (s) => ({
    args: { kind: 'area', name: 'Loft', parentId: s.home.id },
    read: readBack('list_places', {}),
  }),
  update_place: async (s) => ({
    args: { placeId: s.garage.id, name: 'Workshop' },
    read: both(
      readBack('get_place', { placeId: s.garage.id }),
      readBack('get_item', { itemId: s.drill.id })
    ),
  }),
  delete_place: async (s) => ({
    args: { placeId: await emptyContainer(s) },
    read: readBack('list_places', {}),
  }),
  add_items: async (s) => ({
    args: { items: [{ name: 'Wrench', placeId: s.bin3.id, value: 25 }, { name: 'Pliers' }] },
    read: both(readBack('get_place', { placeId: s.bin3.id }), readBack('inventory_summary', {})),
  }),
  update_item: async (s) => ({
    args: { itemId: s.drill.id, name: 'Hammer drill', description: 'SDS', quantity: 2 },
    read: readBack('get_item', { itemId: s.drill.id }),
  }),
  move_items: async (s) => ({
    args: { itemIds: [s.drill.id, s.lamp.id], toPlaceId: s.cabin.id },
    read: both(
      readBack('get_item', { itemId: s.drill.id }),
      readBack('get_item', { itemId: s.lamp.id }),
      readBack('get_place', { placeId: s.cabin.id })
    ),
  }),
  set_item_state: async (s) => ({
    args: { itemId: s.lamp.id, state: 'LOANED', note: 'party', counterparty: 'Sam' },
    read: readBack('get_item', { itemId: s.lamp.id }),
  }),
  delete_item: async (s) => ({
    args: { itemId: s.lamp.id },
    read: both(readBack('get_place', { placeId: s.office.id }), readBack('inventory_summary', {})),
  }),
  attach_file: async (s) => ({
    args: { itemId: s.drill.id, kind: 'photo', base64: PNG_B64, mimeType: 'image/png' },
    read: readBack('get_item', { itemId: s.drill.id }),
  }),
  undo_change: async (s) => {
    const { changeId } = await alice.ok<{ changeId: string }>('update_item', {
      itemId: s.drill.id,
      name: 'Renamed drill',
    });
    return { args: { changeId }, read: readBack('get_item', { itemId: s.drill.id }) };
  },
};

const expectAgentChange = (changes: ChangeOut[], changeId: string, label: string) => {
  const c = changes.find((x) => x.changeId === changeId);
  expect({
    label,
    actorType: c?.actorType,
    principalId: c?.principalId,
    clientName: c?.clientName,
  }).toEqual({
    label,
    actorType: 'agent',
    principalId: `key:${alice.key.id}`,
    clientName: alice.key.name,
  });
};

describe('R3 R4 every write tool: agent attribution and undo', () => {
  test.each([...WRITE_TOOLS])('R3 R4 %s', async (tool) => {
    const s = await seed(alice, ` w-${tool}`);
    const { args, read } = await writes[tool](s);
    const before = await read();

    const { changeId } = await alice.ok<{ changeId: string }>(tool, args);
    expect(typeof changeId).toBe('string');
    expect(await read()).not.toEqual(before);
    expectAgentChange(await allHistory(alice), changeId, tool);

    if (tool !== 'undo_change') {
      const undo = await alice.ok<{ changeId: string }>('undo_change', { changeId });
      expect(undo.changeId).not.toBe(changeId);
      expect({ tool, after: await read() }).toEqual({ tool, after: before });
      expectAgentChange(await allHistory(alice), undo.changeId, `undo of ${tool}`);
    }
  });

  test('R4 undoing an undone change, or one modified since, is CONFLICT and changes nothing', async () => {
    const s = await seed(alice, ' conflict');
    const first = await alice.ok<{ changeId: string }>('update_item', {
      itemId: s.drill.id,
      name: 'Once',
    });
    await alice.ok('undo_change', { changeId: first.changeId });
    const count = (await allHistory(alice)).length;
    expect((await alice.err('undo_change', { changeId: first.changeId })).code).toBe('CONFLICT');
    expect((await allHistory(alice)).length).toBe(count);

    const stale = await alice.ok<{ changeId: string }>('update_item', {
      itemId: s.lamp.id,
      name: 'First',
    });
    await alice.ok('update_item', { itemId: s.lamp.id, name: 'Second' });
    expect((await alice.err('undo_change', { changeId: stale.changeId })).code).toBe('CONFLICT');
    expect((await alice.ok<ItemOut>('get_item', { itemId: s.lamp.id })).name).toBe('Second');
  });
});

describe("R2 another user's IDs are NOT_FOUND", () => {
  let a: Seed;
  let b: Seed;
  let change: string;
  beforeAll(async () => {
    a = await seed(alice, ' r2-a');
    b = await seed(bob, ' r2-b');
    change = (
      await alice.ok<{ changeId: string }>('update_item', { itemId: a.drill.id, quantity: 2 })
    ).changeId;
  });

  test("R2 every ID-taking tool with alice's IDs, called by bob → NOT_FOUND; alice unchanged", async () => {
    const calls: Array<[string, ToolName, Record<string, unknown>]> = [
      ['get_item', 'get_item', { itemId: a.drill.id }],
      ['get_place', 'get_place', { placeId: a.bin3.id }],
      ['get_history by itemId', 'get_history', { itemId: a.drill.id }],
      ['get_history by placeId', 'get_history', { placeId: a.bin3.id }],
      ['search_items by placeId', 'search_items', { placeId: a.bin3.id }],
      ['create_place under it', 'create_place', { kind: 'area', name: 'X', parentId: a.home.id }],
      ['update_place', 'update_place', { placeId: a.bin3.id, name: 'X' }],
      ['delete_place', 'delete_place', { placeId: a.cabin.id }],
      ['add_items into it', 'add_items', { items: [{ name: 'X', placeId: a.bin3.id }] }],
      ['update_item', 'update_item', { itemId: a.drill.id, name: 'X' }],
      ['move_items its item', 'move_items', { itemIds: [a.drill.id], toPlaceId: b.bin3.id }],
      ['move_items into its place', 'move_items', { itemIds: [b.drill.id], toPlaceId: a.bin3.id }],
      ['set_item_state', 'set_item_state', { itemId: a.drill.id, state: 'SOLD' }],
      ['delete_item', 'delete_item', { itemId: a.drill.id }],
      [
        'attach_file',
        'attach_file',
        { itemId: a.drill.id, kind: 'photo', base64: PNG_B64, mimeType: 'image/png' },
      ],
      ['undo_change', 'undo_change', { changeId: change }],
    ];
    const snapshot = async () => ({
      drill: normalize(await alice.ok('get_item', { itemId: a.drill.id })),
      tree: normalize(await alice.ok('list_places', {})),
      history: (await allHistory(alice)).map((c) => c.changeId),
    });
    const before = await snapshot();
    for (const [label, tool, args] of calls) {
      const e = await bob.err(tool, args);
      expect({ label, code: e.code }).toEqual({ label, code: 'NOT_FOUND' });
    }
    expect(await snapshot()).toEqual(before);
    expect((await bob.ok<ItemOut>('get_item', { itemId: b.drill.id })).placeId).toBe(b.bin3.id);
  });

  test("R2 bob's search, places, summary and history hold none of alice's data", async () => {
    const found = await bob.ok<{ items: ItemOut[] }>('search_items', { query: 'Drill r2-a' });
    expect(found.items.map((i) => i.id)).not.toContain(a.drill.id);
    const all = await bob.ok<{ items: ItemOut[] }>('search_items', { limit: 100 });
    expect(all.items.every((i) => i.name.endsWith('r2-b'))).toBe(true);
    const { places } = await bob.ok<{ places: PlaceTreeOut }>('list_places', {});
    expect(JSON.stringify(places)).not.toContain(a.home.id);
    const sum = await bob.ok<{ itemCount: number }>('inventory_summary', {});
    expect(sum.itemCount).toBe(all.items.length);
    expect((await allHistory(bob)).map((c) => c.changeId)).not.toContain(change);
  });
});

describe('R2a scopes', () => {
  let s: Seed;
  let change: string;
  beforeAll(async () => {
    s = await seed(alice, ' r2a');
    change = (
      await alice.ok<{ changeId: string }>('update_item', { itemId: s.drill.id, quantity: 3 })
    ).changeId;
  });

  test.each([...READ_TOOLS])('R2a a read key: %s works', async (tool) => {
    const r = await reader.call(tool, await outcomes[tool].ok(s));
    expect({ tool, isError: r.isError ?? false }).toEqual({ tool, isError: false });
  });

  test('R2a a read key: every write tool → FORBIDDEN naming inventory:write, challenge in _meta; nothing written', async () => {
    const args: Record<(typeof WRITE_TOOLS)[number], Record<string, unknown>> = {
      create_place: { kind: 'location', name: 'Nope' },
      update_place: { placeId: s.cabin.id, name: 'Nope' },
      delete_place: { placeId: s.cabin.id },
      add_items: { items: [{ name: 'Nope', placeId: s.bin3.id }] },
      update_item: { itemId: s.drill.id, name: 'Nope' },
      move_items: { itemIds: [s.drill.id], toPlaceId: s.office.id },
      set_item_state: { itemId: s.drill.id, state: 'SOLD' },
      delete_item: { itemId: s.lamp.id },
      attach_file: { itemId: s.drill.id, kind: 'photo', base64: PNG_B64, mimeType: 'image/png' },
      undo_change: { changeId: change },
    };
    const snapshot = async () => ({
      tree: normalize(await alice.ok('list_places', {})),
      drill: normalize(await alice.ok('get_item', { itemId: s.drill.id })),
      history: (await allHistory(alice)).map((c) => c.changeId),
    });
    const before = await snapshot();
    for (const tool of WRITE_TOOLS) {
      const e = await reader.err(tool, args[tool]);
      expect({
        tool,
        code: e.code,
        named: e.message.includes('inventory:write'),
        text: contentText(e.raw).includes('inventory:write'),
        challenge: e.raw._meta?.['mcp/www_authenticate'],
      }).toEqual({
        tool,
        code: 'FORBIDDEN',
        named: true,
        text: true,
        challenge: insufficientScope(),
      });
    }
    expect(await snapshot()).toEqual(before);
  });

  test('R2a a write key reads and writes', async () => {
    const w = await InprocAgent.connect({ userId: alice.userId, scope: 'write' });
    expect((await w.call('get_item', { itemId: s.drill.id })).isError ?? false).toBe(false);
    expect(
      (await w.call('add_items', { items: [{ name: 'By write key' }] })).isError ?? false
    ).toBe(false);
    await w.close();
  });
});

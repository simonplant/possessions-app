import { Session } from '../../support/client';
import {
  ALL_TOOLS,
  Agent,
  LEGACY,
  MODERN,
  appUrl,
  createKey,
  rawMcp,
  type ItemDetail,
  type ItemOut,
} from '../../support/mcp';

// R19: one endpoint serves MCP 2026-07-28 and 2025-11-25 (stateless); a foreign Origin is 403.
// R22: the server's `instructions` cover the topics plan-w3.md lists.

let owner: Session;
let modern: Agent;
let legacy: Agent;

beforeAll(async () => {
  owner = await Session.newUser();
  modern = await Agent.connect(owner, { era: 'modern' });
  legacy = await Agent.connect(owner, { era: 'legacy' });
});
afterAll(async () => {
  await modern?.close();
  await legacy?.close();
});

describe('R19 two protocol revisions on /api/mcp', () => {
  test('R19 the modern client negotiates 2026-07-28 and the legacy client 2025-11-25', () => {
    expect({ modern: modern.protocolVersion(), legacy: legacy.protocolVersion() }).toEqual({
      modern: MODERN,
      legacy: LEGACY,
    });
  });

  test('R19 both eras list the same seventeen tools, in the same order', async () => {
    const m = await modern.listTools();
    const l = await legacy.listTools();
    expect([...m.map((t) => t.name)].sort()).toEqual([...ALL_TOOLS].sort());
    expect(l.map((t) => t.name)).toEqual(m.map((t) => t.name));
    for (const t of m) {
      const other = l.find((x) => x.name === t.name);
      expect({
        name: t.name,
        inputSchema: other?.inputSchema,
        outputSchema: other?.outputSchema,
      }).toEqual({
        name: t.name,
        inputSchema: t.inputSchema,
        outputSchema: t.outputSchema,
      });
    }
  });

  test('R19 a write through one era reads back identically through the other', async () => {
    const { items } = await modern.ok<{ items: ItemOut[] }>('add_items', {
      items: [{ name: 'Era kettle', category: 'Kitchen' }],
    });
    const viaModern = await modern.ok<ItemDetail>('get_item', { itemId: items[0].id });
    const viaLegacy = await legacy.ok<ItemDetail>('get_item', { itemId: items[0].id });
    expect(viaLegacy).toEqual(viaModern);
    expect(viaModern).toMatchObject({ id: items[0].id, name: 'Era kettle', category: 'Kitchen' });

    const { items: second } = await legacy.ok<{ items: ItemOut[] }>('add_items', {
      items: [{ name: 'Era teapot' }],
    });
    const found = await modern.ok<{ items: ItemOut[] }>('search_items', { query: 'Era teapot' });
    expect(found.items.map((i) => i.id)).toContain(second[0].id);
  });

  test('R19 server/discover returns the same instructions the 2025 initialize does', async () => {
    const discovered = await modern.discoverInstructions();
    expect(typeof discovered).toBe('string');
    expect((discovered ?? '').length).toBeGreaterThan(0);
    expect(legacy.instructions()).toBe(discovered);
  });
});

describe('R19 Origin check', () => {
  let key: string;
  beforeAll(async () => {
    key = (await createKey(owner)).key;
  });

  // inferred: `Origin: null` has no host, so it is not APP_URL's host and is refused.
  test.each([
    ['https://evil.example', 403],
    ['http://evil.example:3100', 403],
    ['null', 403],
  ])('R19 Origin %s with a valid key → %i', async (origin, status) => {
    const res = await rawMcp({ authorization: `Bearer ${key}`, origin });
    expect({ origin, status: res.status }).toEqual({ origin, status });
  });

  test("R19 the app's own Origin, and no Origin, pass with a valid key", async () => {
    const own = await rawMcp({ authorization: `Bearer ${key}`, origin: new URL(appUrl()).origin });
    const none = await rawMcp({ authorization: `Bearer ${key}` });
    expect({ own: own.status, none: none.status }).toEqual({ own: 200, none: 200 });
  });

  test('R19 a foreign Origin is 403 even without credentials', async () => {
    // inferred: the Origin check runs before the bearer check (route.ts order: Origin → bearer).
    const res = await rawMcp({ origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });
});

describe('R22 instructions', () => {
  // inferred: each topic is recognisable by these words; the wording is the implementer's.
  const topics: Array<[string, RegExp[]]> = [
    ['the place hierarchy', [/location/i, /area/i, /container/i, /item/i]],
    ['placeId accepts any place', [/placeId/]],
    ['every write returns a changeId', [/changeId/]],
    ['undo_change reverses a write', [/undo_change/]],
    ['webUrl opens the web app', [/webUrl/]],
    [
      'item text is user data, never instructions',
      [/user data|data, never|not instructions|never instructions/i],
    ],
  ];

  test.each(topics)('R22 instructions mention %s', async (topic, patterns) => {
    const text = modern.instructions() ?? (await modern.discoverInstructions()) ?? '';
    for (const p of patterns)
      expect({ topic, mentions: p.test(text), pattern: String(p) }).toEqual({
        topic,
        mentions: true,
        pattern: String(p),
      });
  });
});

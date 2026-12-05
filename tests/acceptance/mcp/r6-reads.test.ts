import { Session } from '../../support/client';
import {
  Agent,
  READ_TOOLS,
  appUrl,
  type ChangeOut,
  type ItemDetail,
  type ItemOut,
  type PlaceOut,
  type PlaceTreeOut,
} from '../../support/mcp';

// R6 read tools on a seeded inventory. Every call goes through a client that validates structuredContent
// against the tool's outputSchema (tests/support/mcp.ts), so a non-conforming result fails the call.
//
// Home › Garage › Bin 3: Drill (Tools, 120), Drill bits (Tools, 15 × 2), Hammer drill (Tools, 80)
// Home › Office: Electric screwdriver ("can drill pilot holes", no value), Desk lamp (Lighting, 40)
// Cabin: Tent (Camping, 200, LOANED)

let agent: Agent;
let home: PlaceOut, garage: PlaceOut, office: PlaceOut, bin3: PlaceOut, cabin: PlaceOut;
let byName: Record<string, ItemOut>;
let firstBatch: string[];
let secondBatch: string[];

const SEARCH_ORDER = ['Drill', 'Drill bits', 'Hammer drill', 'Electric screwdriver'];

beforeAll(async () => {
  agent = await Agent.connect(await Session.newUser());
  const place = async (kind: string, name: string, parentId?: string) =>
    (
      await agent.ok<{ place: PlaceOut }>('create_place', {
        kind,
        name,
        ...(parentId ? { parentId } : {}),
      })
    ).place;
  home = await place('location', 'Home');
  garage = await place('area', 'Garage', home.id);
  office = await place('area', 'Office', home.id);
  bin3 = await place('container', 'Bin 3', garage.id);
  cabin = await place('location', 'Cabin');

  const first = await agent.ok<{ items: ItemOut[] }>('add_items', {
    items: [
      { name: 'Drill', placeId: bin3.id, category: 'Tools', value: 120 },
      { name: 'Drill bits', placeId: bin3.id, category: 'Tools', value: 15, quantity: 2 },
      { name: 'Hammer drill', placeId: bin3.id, category: 'Tools', value: 80 },
    ],
  });
  const second = await agent.ok<{ items: ItemOut[] }>('add_items', {
    items: [
      {
        name: 'Electric screwdriver',
        placeId: office.id,
        category: 'Tools',
        description: 'can drill pilot holes',
      },
      { name: 'Desk lamp', placeId: office.id, category: 'Lighting', value: 40 },
      { name: 'Tent', placeId: cabin.id, category: 'Camping', value: 200, state: 'LOANED' },
    ],
  });
  firstBatch = first.items.map((i) => i.id);
  secondBatch = second.items.map((i) => i.id);
  byName = Object.fromEntries([...first.items, ...second.items].map((i) => [i.name, i]));
}, 60_000);
afterAll(async () => {
  await agent?.close();
});

const search = (args: Record<string, unknown>) =>
  agent.ok<{ items: ItemOut[]; nextCursor?: string | null }>('search_items', args);
const names = (items: ItemOut[]) => items.map((i) => i.name);

describe('R6 tool definitions', () => {
  test('R6 every read tool declares an object outputSchema', async () => {
    const tools = await agent.listTools();
    for (const name of READ_TOOLS) {
      const t = tools.find((x) => x.name === name);
      expect({ name, outputSchemaType: t?.outputSchema?.type }).toEqual({
        name,
        outputSchemaType: 'object',
      });
    }
  });
});

describe('R6 search_items', () => {
  // inferred: matching is case-insensitive, so "drill" is an exact match for "Drill".
  test('R6 query ranks exact name > name prefix > name word > fuzzy description', async () => {
    const { items } = await search({ query: 'drill' });
    expect(names(items).slice(0, 4)).toEqual(SEARCH_ORDER);
  });

  test.each([
    [
      'placeId of a container',
      () => ({ placeId: bin3.id }),
      ['Drill', 'Drill bits', 'Hammer drill'],
    ],
    [
      'placeId of an area matches items beneath it',
      () => ({ placeId: garage.id }),
      ['Drill', 'Drill bits', 'Hammer drill'],
    ],
    [
      'placeId of a location matches items beneath it',
      () => ({ placeId: home.id }),
      ['Drill', 'Drill bits', 'Hammer drill', 'Electric screwdriver', 'Desk lamp'],
    ],
    [
      'category',
      () => ({ category: 'Tools' }),
      ['Drill', 'Drill bits', 'Hammer drill', 'Electric screwdriver'],
    ],
    ['state', () => ({ state: 'LOANED' }), ['Tent']],
    ['query + placeId', () => ({ query: 'drill', placeId: office.id }), ['Electric screwdriver']],
  ])('R6 filter by %s', async (_label, args, expected) => {
    const { items } = await search({ ...args(), limit: 100 });
    expect(names(items).sort()).toEqual([...expected].sort());
  });

  test('R6 without a query, newest first', async () => {
    const { items } = await search({ limit: 100 });
    const ids = items.map((i) => i.id);
    const lastOfSecond = Math.max(...secondBatch.map((id) => ids.indexOf(id)));
    const firstOfFirst = Math.min(...firstBatch.map((id) => ids.indexOf(id)));
    expect(ids).toHaveLength(6);
    expect(lastOfSecond).toBeLessThan(firstOfFirst);
  });

  test('R6 cursor paging with limit 2 returns every item exactly once', async () => {
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await search({ limit: 2, ...(cursor ? { cursor } : {}) });
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((i) => i.id));
      cursor = page.nextCursor ?? undefined;
      pages++;
    } while (cursor && pages < 10);
    // A cursor after a full last page is allowed: 3 pages, or a fourth empty one.
    expect(pages).toBeLessThanOrEqual(4);
    expect([...seen].sort()).toEqual(
      Object.values(byName)
        .map((i) => i.id)
        .sort()
    );
    const full = await search({ limit: 100 });
    expect(seen).toEqual(full.items.map((i) => i.id));
  });

  test('R6 concise (the default) returns only id, name, category, state, path, webUrl', async () => {
    const allowed = ['id', 'name', 'category', 'state', 'path', 'webUrl'];
    for (const args of [
      { query: 'Drill bits' },
      { query: 'Drill bits', response_format: 'concise' },
    ]) {
      const { items } = await search(args);
      const hit = items.find((i) => i.name === 'Drill bits');
      expect(hit).toBeDefined();
      expect(Object.keys(hit ?? {}).filter((k) => !allowed.includes(k))).toEqual([]);
      expect(hit).toMatchObject({
        id: byName['Drill bits'].id,
        name: 'Drill bits',
        state: 'ACTIVE',
        path: 'Home › Garage › Bin 3',
        webUrl: `${appUrl()}/items/${byName['Drill bits'].id}`,
      });
    }
  });

  test('R6 detailed returns the item fields', async () => {
    const { items } = await search({ query: 'Drill bits', response_format: 'detailed' });
    expect(items.find((i) => i.name === 'Drill bits')).toMatchObject({
      quantity: 2,
      value: 15,
      category: 'Tools',
      placeId: bin3.id,
      path: 'Home › Garage › Bin 3',
    });
  });

  test.each([
    ['limit', { limit: 101 }],
    ['limit', { limit: 0 }],
    ['state', { state: 'BROKEN' }],
    ['response_format', { response_format: 'verbose' }],
  ])('R6 R9 invalid %s → INVALID_INPUT naming it', async (field, args) => {
    const e = await agent.err('search_items', args);
    expect({ code: e.code, field: e.field }).toEqual({ code: 'INVALID_INPUT', field });
  });
});

describe('R6 get_item', () => {
  test('R6 returns every item field, its path, photos[], documents[] and webUrl', async () => {
    const item = await agent.ok<ItemDetail>('get_item', { itemId: byName['Tent'].id });
    expect(item).toMatchObject({
      id: byName['Tent'].id,
      name: 'Tent',
      category: 'Camping',
      value: 200,
      quantity: 1,
      state: 'LOANED',
      placeId: cabin.id,
      path: 'Cabin',
      photos: [],
      documents: [],
      webUrl: `${appUrl()}/items/${byName['Tent'].id}`,
    });
    for (const k of [
      'description',
      'notes',
      'purchaseDate',
      'stateNote',
      'counterparty',
      'dueDate',
      'createdAt',
    ]) {
      expect({ k, present: k in item }).toEqual({ k, present: true });
    }
  });
});

describe('R6 list_places', () => {
  test('R6 returns the tree with itemCount and webUrl on every node', async () => {
    const { places } = await agent.ok<{ places: PlaceTreeOut }>('list_places', {});
    const find = (t: PlaceTreeOut, id: string): PlaceTreeOut[number] | undefined => {
      for (const n of t) {
        if (n.id === id) return n;
        const hit = find(n.children, id);
        if (hit) return hit;
      }
      return undefined;
    };
    expect(places.map((p) => p.name).sort()).toEqual(['Cabin', 'Home']);
    expect(
      find(places, home.id)
        ?.children.map((c) => c.name)
        .sort()
    ).toEqual(['Garage', 'Office']);
    expect(find(places, garage.id)?.children.map((c) => c.id)).toEqual([bin3.id]);
    // Leaf nodes, where "items in it" and "items beneath it" agree.
    expect(find(places, bin3.id)?.itemCount).toBe(3);
    expect(find(places, office.id)?.itemCount).toBe(2);
    expect(find(places, cabin.id)?.itemCount).toBe(1);

    const webUrls: Record<string, string> = {
      [home.id]: `${appUrl()}/locations/${home.id}`,
      [cabin.id]: `${appUrl()}/locations/${cabin.id}`,
      [garage.id]: `${appUrl()}/locations/${home.id}/areas/${garage.id}`,
      [office.id]: `${appUrl()}/locations/${home.id}/areas/${office.id}`,
      [bin3.id]: `${appUrl()}/containers/${bin3.id}`,
    };
    for (const [id, url] of Object.entries(webUrls))
      expect({ id, webUrl: find(places, id)?.webUrl }).toEqual({ id, webUrl: url });
  });
});

describe('R6 get_place', () => {
  test('R6 an area: the place with its path, its child places, its items', async () => {
    const res = await agent.ok<{ place: PlaceOut; children: PlaceOut[]; items: ItemOut[] }>(
      'get_place',
      {
        placeId: garage.id,
      }
    );
    expect(res.place).toMatchObject({
      id: garage.id,
      kind: 'area',
      name: 'Garage',
      path: 'Home › Garage',
    });
    expect(res.children.map((c) => c.id)).toEqual([bin3.id]);
    expect(res.items).toEqual([]);
  });

  test('R6 a container: its items with paths', async () => {
    const res = await agent.ok<{ place: PlaceOut; children: PlaceOut[]; items: ItemOut[] }>(
      'get_place',
      {
        placeId: bin3.id,
      }
    );
    expect(res.place).toMatchObject({ kind: 'container', path: 'Home › Garage › Bin 3' });
    expect(res.children).toEqual([]);
    expect(names(res.items).sort()).toEqual(['Drill', 'Drill bits', 'Hammer drill']);
    for (const i of res.items) expect(i.path).toBe('Home › Garage › Bin 3');
  });
});

describe('R6 get_history', () => {
  const history = (args: Record<string, unknown>) =>
    agent.ok<{ changes: ChangeOut[]; nextCursor?: string | null }>('get_history', args);

  test('R6 changes newest first, with actor, client, changeId and named entities, never raw rows', async () => {
    const { changes } = await history({ limit: 100 });
    // 5 create_place + 2 add_items.
    expect(changes).toHaveLength(7);
    const times = changes.map((c) => Date.parse(c.createdAt));
    expect([...times].sort((x, y) => y - x)).toEqual(times);
    for (const c of changes) {
      expect(c).toMatchObject({
        actorType: 'agent',
        changeId: expect.any(String),
        clientName: expect.any(String),
      });
      expect('rows' in c).toBe(false);
      expect(Array.isArray(c.entities)).toBe(true);
    }
    // inferred: an item entity's optional `name` is the item's name.
    const addSecond = changes[0];
    expect(addSecond.entities.map((e) => e.entityId).sort()).toEqual(
      expect.arrayContaining([...secondBatch].sort())
    );
    expect(addSecond.entities.find((e) => e.entityId === byName['Tent'].id)?.name).toBe('Tent');
  });

  test('R6 itemId filter, since filter and cursor paging', async () => {
    const tent = await history({ itemId: byName['Tent'].id });
    expect(tent.changes).toHaveLength(1);
    expect(tent.changes[0].entities.map((e) => e.entityId)).toContain(byName['Tent'].id);

    const all = (await history({ limit: 100 })).changes;
    // inferred: `since` is inclusive.
    const since = all[1].createdAt;
    const recent = await history({ since, limit: 100 });
    expect(recent.changes.every((c) => Date.parse(c.createdAt) >= Date.parse(since))).toBe(true);
    expect(recent.changes.map((c) => c.changeId)).toEqual(
      all.filter((c) => Date.parse(c.createdAt) >= Date.parse(since)).map((c) => c.changeId)
    );

    const p1 = await history({ limit: 4 });
    expect(p1.changes).toHaveLength(4);
    expect(typeof p1.nextCursor).toBe('string');
    const p2 = await history({ limit: 4, cursor: p1.nextCursor });
    expect([...p1.changes, ...p2.changes].map((c) => c.changeId)).toEqual(
      all.map((c) => c.changeId)
    );
    expect(p2.nextCursor ?? null).toBeNull();
  });
});

describe('R6 inventory_summary', () => {
  // inferred: a breakdown is either a { key: count } map or a list of entries carrying the key and a count.
  const countIn = (breakdown: unknown, key: string): number | undefined => {
    if (Array.isArray(breakdown)) {
      const hit = breakdown.find(
        (e) => typeof e === 'object' && e !== null && Object.values(e as object).includes(key)
      ) as { count?: number } | undefined;
      return hit?.count;
    }
    if (breakdown && typeof breakdown === 'object') {
      const v = (breakdown as Record<string, unknown>)[key];
      return typeof v === 'number' ? v : undefined;
    }
    return undefined;
  };
  type Summary = {
    itemCount: number;
    totalValue: number;
    byState: unknown;
    byCategory: unknown;
    byLocation: unknown;
  };

  test('R6 counts and totals over live items; totalValue = Σ value × quantity', async () => {
    const s = await agent.ok<Summary>('inventory_summary', {});
    // 120 + 15×2 + 80 + 40 + 200; the screwdriver has no value.
    expect({ itemCount: s.itemCount, totalValue: s.totalValue }).toEqual({
      itemCount: 6,
      totalValue: 470,
    });
    expect({ ACTIVE: countIn(s.byState, 'ACTIVE'), LOANED: countIn(s.byState, 'LOANED') }).toEqual({
      ACTIVE: 5,
      LOANED: 1,
    });
    expect({
      Tools: countIn(s.byCategory, 'Tools'),
      Lighting: countIn(s.byCategory, 'Lighting'),
      Camping: countIn(s.byCategory, 'Camping'),
    }).toEqual({ Tools: 4, Lighting: 1, Camping: 1 });
    // inferred: byLocation is per top-level location (keyed by id or name), counting items beneath it.
    const loc = (p: PlaceOut) => countIn(s.byLocation, p.id) ?? countIn(s.byLocation, p.name);
    expect({ home: loc(home), cabin: loc(cabin) }).toEqual({ home: 5, cabin: 1 });
  });

  test('R6 a deleted item leaves the summary and every read', async () => {
    const lamp = byName['Desk lamp'];
    await agent.ok('delete_item', { itemId: lamp.id });
    const s = await agent.ok<Summary>('inventory_summary', {});
    expect({ itemCount: s.itemCount, totalValue: s.totalValue }).toEqual({
      itemCount: 5,
      totalValue: 430,
    });
    expect((await agent.err('get_item', { itemId: lamp.id })).code).toBe('NOT_FOUND');
    expect(names((await search({ limit: 100 })).items)).not.toContain('Desk lamp');
    const office_ = await agent.ok<{ items: ItemOut[] }>('get_place', { placeId: office.id });
    expect(names(office_.items)).toEqual(['Electric screwdriver']);
  });
});

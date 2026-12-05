import { InprocAgent, boot } from '../../support/inproc-mcp';
import type { ItemOut, PlaceOut } from '../../support/mcp';

// search_items over the domain's searchItems (plan-w3.md, Interface): placeId matches the place and
// beneath it; with a query, exact name > name prefix > name word > fuzzy name/description/category;
// without one, newest first; limit 1–100, default 25; an opaque cursor.

let agent: InprocAgent;
let home: PlaceOut, garage: PlaceOut, office: PlaceOut, bin3: PlaceOut, cabin: PlaceOut;
const ids: Record<string, string> = {};

const place = async (kind: string, name: string, parentId?: string) =>
  (
    await agent.ok<{ place: PlaceOut }>('create_place', {
      kind,
      name,
      ...(parentId ? { parentId } : {}),
    })
  ).place;
const add = async (items: Array<Record<string, unknown>>) => {
  const res = await agent.ok<{ items: ItemOut[] }>('add_items', { items });
  for (const i of res.items) ids[i.name] = i.id;
  return res.items;
};
const search = (args: Record<string, unknown>) =>
  agent.ok<{ items: ItemOut[]; nextCursor?: string | null }>('search_items', args);
const names = async (args: Record<string, unknown>) =>
  (await search({ limit: 100, ...args })).items.map((i) => i.name);

beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  agent = await InprocAgent.connect();
  home = await place('location', 'Home');
  garage = await place('area', 'Garage', home.id);
  office = await place('area', 'Office', home.id);
  bin3 = await place('container', 'Bin 3', garage.id);
  cabin = await place('location', 'Cabin');
  await add([
    { name: 'Drill', placeId: bin3.id, category: 'Tools', value: 120 },
    { name: 'Drill bits', placeId: bin3.id, category: 'Tools' },
    { name: 'Hammer drill', placeId: bin3.id, category: 'Tools' },
  ]);
  await add([
    {
      name: 'Electric screwdriver',
      placeId: office.id,
      category: 'Tools',
      description: 'can drill pilot holes',
    },
    { name: 'Desk lamp', placeId: office.id, category: 'Lighting' },
    { name: 'Sofa', placeId: cabin.id, category: 'Furniture' },
    { name: 'Television', placeId: cabin.id, category: 'Electronics' },
    { name: 'Refrigerator', placeId: cabin.id, category: 'Appliances' },
    { name: 'Couch cushion', placeId: cabin.id, category: 'Furniture' },
    { name: 'Camera', placeId: office.id, category: 'Electronics' },
    { name: 'Tent', placeId: cabin.id, category: 'Camping', state: 'LOANED' },
  ]);
}, 60_000);
afterAll(async () => {
  await agent?.close();
});

describe('search ranking and filters', () => {
  // inferred: matching is case-insensitive.
  test('ranking: exact name > name prefix > name word > fuzzy description', async () => {
    expect((await names({ query: 'drill' })).slice(0, 4)).toEqual([
      'Drill',
      'Drill bits',
      'Hammer drill',
      'Electric screwdriver',
    ]);
  });

  test('a name prefix matches ("cam" finds Camera)', async () => {
    expect(await names({ query: 'cam' })).toContain('Camera');
  });

  test('a category matches', async () => {
    expect(await names({ query: 'Appliances' })).toEqual(['Refrigerator']);
  });

  test('a query matching nothing returns nothing', async () => {
    expect(await names({ query: 'xylophone' })).toEqual([]);
  });

  test.each([
    ['a container', () => bin3.id, ['Drill', 'Drill bits', 'Hammer drill']],
    ['an area, items beneath it', () => garage.id, ['Drill', 'Drill bits', 'Hammer drill']],
    [
      'a location, items beneath it',
      () => home.id,
      ['Drill', 'Drill bits', 'Hammer drill', 'Electric screwdriver', 'Desk lamp', 'Camera'],
    ],
  ])('placeId of %s', async (_l, id, expected) => {
    expect((await names({ placeId: id() })).sort()).toEqual([...expected].sort());
  });

  test('category, state, and query + placeId filters', async () => {
    expect((await names({ category: 'Electronics' })).sort()).toEqual(['Camera', 'Television']);
    expect(await names({ state: 'LOANED' })).toEqual(['Tent']);
    expect(await names({ query: 'drill', placeId: office.id })).toEqual(['Electric screwdriver']);
  });

  test('without a query, newest first', async () => {
    const all = await names({});
    expect(all).toHaveLength(11);
    expect(all.indexOf('Tent')).toBeLessThan(all.indexOf('Drill'));
    expect(all.indexOf('Camera')).toBeLessThan(all.indexOf('Hammer drill'));
  });

  test('cursor paging returns every item once, in the unpaged order', async () => {
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
      const res = await search({ limit: 4, ...(cursor ? { cursor } : {}) });
      expect(res.items.length).toBeLessThanOrEqual(4);
      seen.push(...res.items.map((i) => i.name));
      cursor = res.nextCursor ?? undefined;
      if (!cursor) break;
    }
    expect(seen).toEqual(await names({}));
  });

  test('query results page with the cursor too', async () => {
    const p1 = await search({ query: 'drill', limit: 2 });
    expect(p1.items.map((i) => i.name)).toEqual(['Drill', 'Drill bits']);
    expect(typeof p1.nextCursor).toBe('string');
    const p2 = await search({ query: 'drill', limit: 2, cursor: p1.nextCursor });
    expect(p2.items.map((i) => i.name)).toEqual(['Hammer drill', 'Electric screwdriver']);
  });

  test('limit defaults to 25', async () => {
    const solo = await InprocAgent.connect();
    await solo.ok('add_items', {
      items: Array.from({ length: 30 }, (_, i) => ({ name: `Screw ${i}` })),
    });
    const res = await solo.ok<{ items: ItemOut[]; nextCursor?: string | null }>('search_items', {});
    expect(res.items).toHaveLength(25);
    expect(typeof res.nextCursor).toBe('string');
    const full = await solo.ok<{ items: ItemOut[] }>('search_items', { limit: 100 });
    expect(full.items).toHaveLength(30);
    const one = await solo.ok<{ items: ItemOut[] }>('search_items', { limit: 1 });
    expect(one.items).toHaveLength(1);
    await solo.close();
  });

  // inferred: a cursor that is not one the server issued is bad input naming `cursor`.
  test('a forged cursor → INVALID_INPUT naming cursor', async () => {
    const e = await agent.err('search_items', { cursor: 'not-a-cursor' });
    expect({ code: e.code, field: e.field }).toEqual({ code: 'INVALID_INPUT', field: 'cursor' });
  });
});

// inferred: plan-w3.md names synonymsFor but not its table; these pairs are the acceptance criteria of
// the search backlog item (D1-003: couch/sofa, TV/television, fridge/refrigerator).
describe('search synonym expansion', () => {
  test.each([
    ['couch', 'Sofa'],
    ['tv', 'Television'],
    ['fridge', 'Refrigerator'],
  ])('"%s" finds %s', async (query, name) => {
    expect(await names({ query })).toContain(name);
  });

  test.each([
    ['sofa', 'Couch cushion'],
    ['television', 'Television'],
    ['refrigerator', 'Refrigerator'],
  ])('the mapping runs both ways: "%s" finds %s', async (query, name) => {
    expect(await names({ query })).toContain(name);
  });

  test('a synonym does not widen the search to unrelated items', async () => {
    const found = await names({ query: 'fridge' });
    expect(found).toEqual(['Refrigerator']);
  });

  test('a direct name match ranks above a synonym match', async () => {
    // "Couch cushion" matches "couch" by name prefix; "Sofa" only through the synonym.
    const found = await names({ query: 'couch' });
    expect(found.indexOf('Couch cushion')).toBeLessThan(found.indexOf('Sofa'));
  });
});

// Without `state`, SOLD, DONATED and DISPOSED items are left out (plan-w3.md, Interface); an explicit
// state filter finds items in any state.
describe('items in terminal states', () => {
  let solo: InprocAgent;
  const made: Record<string, string> = {};
  beforeAll(async () => {
    solo = await InprocAgent.connect();
    const { items } = await solo.ok<{ items: ItemOut[] }>('add_items', {
      items: ['Disposed', 'Sold', 'Donated', 'Loaned', 'Unknown', 'Active'].map((n) => ({
        name: `Kettle ${n}`,
      })),
    });
    for (const i of items) made[i.name.split(' ')[1]] = i.id;
    for (const [n, state] of [
      ['Disposed', 'DISPOSED'],
      ['Sold', 'SOLD'],
      ['Donated', 'DONATED'],
      ['Loaned', 'LOANED'],
      ['Unknown', 'UNKNOWN'],
    ]) {
      await solo.ok('set_item_state', {
        itemId: made[n],
        state,
        ...(state === 'LOANED' ? { counterparty: 'Jo' } : {}),
      });
    }
  });
  afterAll(async () => {
    await solo?.close();
  });
  const found = async (args: Record<string, unknown>) =>
    (await solo.ok<{ items: ItemOut[] }>('search_items', { limit: 100, ...args })).items.map(
      (i) => i.id
    );

  test('a DISPOSED item is left out of a search with no query and no state filter', async () => {
    expect(await found({})).not.toContain(made.Disposed);
  });

  test('a DISPOSED item is left out of a query search with no state filter', async () => {
    expect(await found({ query: 'Kettle' })).not.toContain(made.Disposed);
  });

  test.each(['Sold', 'Donated'])(
    'a %s item is left out of a search with no state filter, with or without a query',
    async (n) => {
      expect(await found({})).not.toContain(made[n]);
      expect(await found({ query: 'Kettle' })).not.toContain(made[n]);
      expect(await found({ query: `Kettle ${n}` })).not.toContain(made[n]);
    }
  );

  test('a default search holds exactly the live-state items', async () => {
    const live = ['Loaned', 'Unknown', 'Active'].map((n) => made[n]).sort();
    expect((await found({})).sort()).toEqual(live);
    expect((await found({ query: 'Kettle' })).sort()).toEqual(live);
  });

  test.each([
    ['Sold', 'SOLD'],
    ['Donated', 'DONATED'],
  ])('state=%s returns the item with its state, with or without a query', async (n, state) => {
    for (const args of [{ state }, { state, query: 'Kettle' }]) {
      const { items } = await solo.ok<{ items: ItemOut[] }>('search_items', {
        limit: 100,
        ...args,
      });
      expect(items.map((i) => ({ id: i.id, state: i.state }))).toEqual([{ id: made[n], state }]);
    }
  });

  test.each(['Loaned', 'Unknown', 'Active'])('a %s item is in a default search', async (n) => {
    expect(await found({})).toContain(made[n]);
    expect(await found({ query: 'Kettle' })).toContain(made[n]);
  });

  test.each([
    ['Disposed', 'DISPOSED'],
    ['Sold', 'SOLD'],
    ['Donated', 'DONATED'],
  ])('an explicit state filter finds the %s item', async (n, state) => {
    expect(await found({ state })).toEqual([made[n]]);
  });
});

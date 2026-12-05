import { Session } from '../../support/client';
import {
  Agent,
  PNG_B64,
  allHistory,
  normalize,
  seed,
  type ItemOut,
  type PlaceTreeOut,
  type Seed,
  type ToolName,
} from '../../support/mcp';

// R2: every read and write is scoped to the key's user. Another user's IDs are NOT_FOUND, exactly as an
// ID that never existed, and search and summary never include another user's items.

let alice: Agent;
let bob: Agent;
let a: Seed;
let b: Seed;
let aliceChange: string;

beforeAll(async () => {
  alice = await Agent.connect(await Session.newUser());
  bob = await Agent.connect(await Session.newUser());
  a = await seed(alice, ' alice-r2');
  b = await seed(bob, ' bob-r2');
  aliceChange = (
    await alice.ok<{ changeId: string }>('update_item', { itemId: a.drill.id, quantity: 2 })
  ).changeId;
});
afterAll(async () => {
  await alice?.close();
  await bob?.close();
});

/** Every ID-taking call, built from a set of IDs (the other user's, or fresh UUIDs). */
type Ids = { item: string; place: string; area: string; location: string; change: string };
const calls = (ids: Ids, own: Seed): Array<[string, ToolName, Record<string, unknown>]> => [
  ['get_item', 'get_item', { itemId: ids.item }],
  ['get_place', 'get_place', { placeId: ids.place }],
  ['get_history by itemId', 'get_history', { itemId: ids.item }],
  ['get_history by placeId', 'get_history', { placeId: ids.place }],
  ['search_items by placeId', 'search_items', { placeId: ids.place }],
  [
    'create_place under it',
    'create_place',
    { kind: 'area', name: 'Intruder', parentId: ids.location },
  ],
  ['update_place', 'update_place', { placeId: ids.place, name: 'Renamed by intruder' }],
  ['delete_place', 'delete_place', { placeId: ids.area }],
  ['add_items into it', 'add_items', { items: [{ name: 'Planted', placeId: ids.place }] }],
  ['update_item', 'update_item', { itemId: ids.item, name: 'Renamed by intruder' }],
  [
    'move_items, its item to my place',
    'move_items',
    { itemIds: [ids.item], toPlaceId: own.bin3.id },
  ],
  [
    'move_items, my item to its place',
    'move_items',
    { itemIds: [own.drill.id], toPlaceId: ids.place },
  ],
  ['set_item_state', 'set_item_state', { itemId: ids.item, state: 'SOLD' }],
  ['delete_item', 'delete_item', { itemId: ids.item }],
  [
    'attach_file',
    'attach_file',
    { itemId: ids.item, kind: 'photo', base64: PNG_B64, mimeType: 'image/png' },
  ],
  ['undo_change', 'undo_change', { changeId: ids.change }],
];

describe("R2 another user's IDs are NOT_FOUND", () => {
  test("R2 every ID-taking tool with alice's IDs, called by bob → NOT_FOUND, and alice's data is unchanged", async () => {
    const aliceIds: Ids = {
      item: a.drill.id,
      place: a.bin3.id,
      area: a.office.id,
      location: a.home.id,
      change: aliceChange,
    };
    const before = {
      drill: normalize(await alice.ok('get_item', { itemId: a.drill.id })),
      tree: normalize(await alice.ok('list_places', {})),
      history: (await allHistory(alice)).map((c) => c.changeId),
    };

    for (const [label, tool, args] of calls(aliceIds, b)) {
      const e = await bob.err(tool, args);
      expect({ label, code: e.code }).toEqual({ label, code: 'NOT_FOUND' });
    }

    expect({
      drill: normalize(await alice.ok('get_item', { itemId: a.drill.id })),
      tree: normalize(await alice.ok('list_places', {})),
      history: (await allHistory(alice)).map((c) => c.changeId),
    }).toEqual(before);
    // bob's own item never moved into alice's place.
    expect((await bob.ok<ItemOut>('get_item', { itemId: b.drill.id })).placeId).toBe(b.bin3.id);
  });

  test("R2 the error for alice's ID is indistinguishable from the error for an ID that never existed", async () => {
    const aliceIds: Ids = {
      item: a.drill.id,
      place: a.bin3.id,
      area: a.office.id,
      location: a.home.id,
      change: aliceChange,
    };
    const ghost: Ids = {
      item: crypto.randomUUID(),
      place: crypto.randomUUID(),
      area: crypto.randomUUID(),
      location: crypto.randomUUID(),
      change: crypto.randomUUID(),
    };
    const foreign = calls(aliceIds, b);
    const missing = calls(ghost, b);
    // A handful of representative tools keeps this under the per-key budget several times over.
    for (const i of [0, 1, 6, 9, 15]) {
      const [label, tool] = foreign[i];
      const ef = await bob.err(tool, foreign[i][2]);
      const em = await bob.err(tool, missing[i][2]);
      const scrub = (m: string) =>
        Object.values({ ...aliceIds, ...ghost }).reduce((s, id) => s.split(id).join('<id>'), m);
      expect({ label, code: ef.code, field: ef.field, message: scrub(ef.message) }).toEqual({
        label,
        code: em.code,
        field: em.field,
        message: scrub(em.message),
      });
    }
  });
});

describe("R2 search, places and summary never include another user's data", () => {
  test("R2 bob's search for alice's item name finds nothing; with no query, only bob's items", async () => {
    const named = await bob.ok<{ items: ItemOut[] }>('search_items', { query: 'Drill alice-r2' });
    expect(named.items.map((i) => i.id)).not.toContain(a.drill.id);
    const all = await bob.ok<{ items: ItemOut[] }>('search_items', { limit: 100 });
    expect(all.items.map((i) => i.id).sort()).toEqual([b.drill.id, b.lamp.id].sort());
  });

  test("R2 bob's place tree holds only bob's places", async () => {
    const { places } = await bob.ok<{ places: PlaceTreeOut }>('list_places', {});
    const ids = (t: PlaceTreeOut): string[] => t.flatMap((n) => [n.id, ...ids(n.children)]);
    expect(ids(places).sort()).toEqual(
      [b.home.id, b.garage.id, b.office.id, b.bin3.id, b.cabin.id].sort()
    );
  });

  test("R2 bob's summary counts only bob's two items and their value", async () => {
    const s = await bob.ok<{ itemCount: number; totalValue: number }>('inventory_summary', {});
    expect({ itemCount: s.itemCount, totalValue: s.totalValue }).toEqual({
      itemCount: 2,
      totalValue: 160,
    });
  });

  test("R2 bob's history holds none of alice's changes", async () => {
    const ids = (await allHistory(bob)).map((c) => c.changeId);
    expect(ids).not.toContain(aliceChange);
  });
});

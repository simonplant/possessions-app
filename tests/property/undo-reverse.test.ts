import fc from 'fast-check';
import { createTestUser, type Actor } from '../support/users';
import { buildWorld, d, snapshot, type ItemState, type World } from '../support/domain';

// R4 reconciliation: for any sequence of writes, undoing them in reverse restores the initial state.

const name = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9 ]{0,15}$/);
const state = fc.constantFrom<ItemState>(
  'ACTIVE',
  'LOANED',
  'SOLD',
  'DONATED',
  'DISPOSED',
  'UNKNOWN'
);
const pick = fc.nat({ max: 1000 });

type Op =
  | { t: 'createArea'; name: string; parent: number }
  | { t: 'renamePlace'; place: number; name: string }
  | { t: 'addItems'; names: string[]; place: number }
  | { t: 'updateItem'; item: number; name: string; quantity: number }
  | { t: 'moveItems'; items: number[]; place: number }
  | { t: 'setItemState'; item: number; state: ItemState }
  | { t: 'deleteItem'; item: number }
  | { t: 'deleteEmptyArea'; area: number };

const op: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ t: fc.constant('createArea' as const), name, parent: pick }),
  fc.record({ t: fc.constant('renamePlace' as const), place: pick, name }),
  fc.record({
    t: fc.constant('addItems' as const),
    names: fc.array(name, { minLength: 1, maxLength: 3 }),
    place: pick,
  }),
  fc.record({
    t: fc.constant('updateItem' as const),
    item: pick,
    name,
    quantity: fc.integer({ min: 1, max: 9 }),
  }),
  fc.record({
    t: fc.constant('moveItems' as const),
    items: fc.array(pick, { minLength: 1, maxLength: 3 }),
    place: pick,
  }),
  fc.record({ t: fc.constant('setItemState' as const), item: pick, state }),
  fc.record({ t: fc.constant('deleteItem' as const), item: pick }),
  fc.record({ t: fc.constant('deleteEmptyArea' as const), area: pick })
);

// inferred: moving an item to its current place, or setting its current state, is a valid write.

/** Live places and items as the test's own model, so every generated op is a valid write. */
class Model {
  places: string[];
  locations: string[];
  createdAreas: string[] = [];
  itemPlace = new Map<string, string>();
  constructor(w: World) {
    this.places = [...w.ids.places];
    this.locations = [w.places.home.id, w.places.cabin.id];
    for (const i of [w.items.drill, w.items.saw]) this.itemPlace.set(i.id, w.places.bin1.id);
    this.itemPlace.set(w.items.lamp.id, w.places.office.id);
  }
  get items() {
    return [...this.itemPlace.keys()];
  }
}
const at = <T>(xs: T[], i: number): T | undefined => (xs.length ? xs[i % xs.length] : undefined);

async function apply(a: Actor, m: Model, o: Op, seen: { items: string[]; places: string[] }) {
  switch (o.t) {
    case 'createArea': {
      const r = await d.createPlace(a, {
        kind: 'area',
        name: o.name,
        parentId: at(m.locations, o.parent),
      });
      m.places.push(r.place.id);
      m.createdAreas.push(r.place.id);
      seen.places.push(r.place.id);
      return r.changeId;
    }
    case 'renamePlace':
      return (await d.updatePlace(a, at(m.places, o.place) as string, { name: o.name })).changeId;
    case 'addItems': {
      const placeId = at(m.places, o.place) as string;
      const r = await d.addItems(
        a,
        o.names.map((n) => ({ name: n, placeId }))
      );
      for (const i of r.items) {
        m.itemPlace.set(i.id, placeId);
        seen.items.push(i.id);
      }
      return r.changeId;
    }
    case 'updateItem': {
      const id = at(m.items, o.item);
      if (!id) return undefined;
      return (await d.updateItem(a, id, { name: o.name, quantity: o.quantity })).changeId;
    }
    case 'moveItems': {
      const ids = [...new Set(o.items.map((i) => at(m.items, i)).filter((x): x is string => !!x))];
      if (!ids.length) return undefined;
      const placeId = at(m.places, o.place) as string;
      const r = await d.moveItems(a, ids, placeId);
      for (const id of ids) m.itemPlace.set(id, placeId);
      return r.changeId;
    }
    case 'setItemState': {
      const id = at(m.items, o.item);
      if (!id) return undefined;
      return (await d.setItemState(a, id, { state: o.state })).changeId;
    }
    case 'deleteItem': {
      const id = at(m.items, o.item);
      if (!id) return undefined;
      m.itemPlace.delete(id);
      return (await d.deleteItem(a, id)).changeId;
    }
    case 'deleteEmptyArea': {
      const occupied = new Set(m.itemPlace.values());
      const id = at(
        m.createdAreas.filter((p) => !occupied.has(p)),
        o.area
      );
      if (!id) return undefined;
      m.createdAreas = m.createdAreas.filter((p) => p !== id);
      m.places = m.places.filter((p) => p !== id);
      return (await d.deletePlace(a, id)).changeId;
    }
  }
}

describe('R4 property: undoing any write sequence in reverse restores the initial state', () => {
  test('R4 reverse undo of a random write sequence equals the starting reads', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(op, { minLength: 1, maxLength: 8 }), async (ops) => {
        const user = await createTestUser();
        const world = await buildWorld(user.agent);
        const initial = await snapshot(user.userId, world.ids);

        const model = new Model(world);
        const seen = { items: [] as string[], places: [] as string[] };
        const changeIds: string[] = [];
        for (const o of ops) {
          const id = await apply(user.agent, model, o, seen);
          if (id) changeIds.push(id);
        }
        for (const id of [...changeIds].reverse()) await d.undoChange(user.agent, id);

        const final = await snapshot(user.userId, {
          items: [...world.ids.items, ...seen.items],
          places: [...world.ids.places, ...seen.places],
        });
        expect(final.tree).toEqual(initial.tree);
        for (const id of world.ids.items) expect(final.items[id]).toEqual(initial.items[id]);
        for (const id of world.ids.places) expect(final.places[id]).toEqual(initial.places[id]);
        for (const id of seen.items)
          expect({ id, read: final.items[id] }).toEqual({ id, read: 'NOT_FOUND' });
        for (const id of seen.places)
          expect({ id, read: final.places[id] }).toEqual({ id, read: 'NOT_FOUND' });
      }),
      { seed: 4242, numRuns: 15 }
    );
  }, 180_000);
});

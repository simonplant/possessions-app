import { createTestUser, type Actor } from '../../support/users';
import {
  allChanges,
  buildWorld,
  d,
  expectCode,
  findInTree,
  fullState,
  PDF,
  PNG,
  snapshot,
  type Ids,
  type World,
} from '../../support/domain';

// R4: undo_change restores every row the change touched to its prior state, records the undo as a new
// change, and returns its changeId. Undoing an undone change, or a change whose rows were modified since,
// returns CONFLICT and changes nothing. Plan: so does an undo that would reference a now-deleted place.

type Scenario = {
  fn: string;
  write: (a: Actor, w: World) => Promise<{ changeId: string; created?: Partial<Ids> }>;
};

const scenarios: Scenario[] = [
  {
    fn: 'createPlace',
    write: async (a, w) => {
      const r = await d.createPlace(a, {
        kind: 'container',
        name: 'Bin 3',
        parentId: w.places.garage.id,
      });
      return { changeId: r.changeId, created: { places: [r.place.id] } };
    },
  },
  {
    fn: 'updatePlace (rename, details)',
    write: (a, w) =>
      d.updatePlace(a, w.places.home.id, {
        name: 'House',
        details: { description: 'Main house', address: '1 Elm St' },
      }),
  },
  {
    fn: 'updatePlace (move a container holding items)',
    write: (a, w) => d.updatePlace(a, w.places.bin1.id, { parentId: w.places.shed.id }),
  },
  { fn: 'deletePlace', write: (a, w) => d.deletePlace(a, w.places.bin2.id) },
  {
    fn: 'addItems',
    write: async (a, w) => {
      const r = await d.addItems(a, [
        { name: 'Hammer', placeId: w.places.bin2.id, quantity: 2, value: 25 },
        { name: 'Rug', state: 'UNKNOWN' },
      ]);
      return { changeId: r.changeId, created: { items: r.items.map((i) => i.id) } };
    },
  },
  {
    fn: 'updateItem',
    write: (a, w) =>
      d.updateItem(a, w.items.drill.id, {
        name: 'Impact drill',
        category: 'Tools',
        quantity: 3,
        value: 149.99,
        notes: 'Battery in Bin 2',
      }),
  },
  {
    fn: 'moveItems',
    write: (a, w) => d.moveItems(a, [w.items.drill.id, w.items.lamp.id], w.places.shed.id),
  },
  {
    fn: 'setItemState',
    write: (a, w) =>
      d.setItemState(a, w.items.saw.id, {
        state: 'LOANED',
        note: 'For the deck',
        counterparty: 'Ana',
        dueDate: '2027-01-15',
      }),
  },
  { fn: 'deleteItem', write: (a, w) => d.deleteItem(a, w.items.lamp.id) },
  {
    fn: 'attachFile',
    write: (a, w) =>
      d.attachFile(a, w.items.drill.id, {
        kind: 'receipt',
        bytes: PDF,
        mimeType: 'application/pdf',
      }),
  },
];

async function setup() {
  const user = await createTestUser();
  const world = await buildWorld(user.agent);
  return { user, world };
}

const withCreated = (ids: Ids, created: Partial<Ids> = {}): Ids => ({
  places: [...ids.places, ...(created.places ?? [])],
  items: [...ids.items, ...(created.items ?? [])],
});

describe('R4 undo restores every read to its pre-write value', () => {
  test.each(scenarios)(
    'R4 $fn then undoChange: reads equal the pre-write reads',
    async ({ write }) => {
      const { user, world } = await setup();
      const before = await snapshot(user.userId, world.ids);

      const { changeId, created } = await write(user.agent, world);
      const ids = withCreated(world.ids, created);
      const undo = await d.undoChange(user.agent, changeId);

      expect(undo.changeId).not.toBe(changeId);
      const after = await snapshot(user.userId, ids);
      expect({
        tree: after.tree,
        items: pick(after.items, world.ids.items),
        places: pick(after.places, world.ids.places),
      }).toEqual(before);
      // Rows the change created are gone again.
      for (const id of [...(created?.items ?? []), ...(created?.places ?? [])]) {
        expect({ id, read: after.items[id] ?? after.places[id] }).toEqual({
          id,
          read: 'NOT_FOUND',
        });
      }
    }
  );
});

const pick = (rec: Record<string, unknown>, keys: string[]) =>
  Object.fromEntries(keys.map((k) => [k, rec[k]]));

describe('R4 undo is itself a change', () => {
  test('R4 undoChange appends a change that names the undone change, and marks the original undone', async () => {
    const { user, world } = await setup();
    const edit = await d.updateItem(user.agent, world.items.drill.id, { name: 'Impact drill' });
    const undo = await d.undoChange(user.web, edit.changeId);

    const changes = await allChanges(user.userId);
    expect(changes[0]).toMatchObject({
      changeId: undo.changeId,
      kind: 'undoChange',
      actorType: 'user',
      principalId: 'web',
      undoes: edit.changeId,
    });
    expect(changes.find((c) => c.changeId === edit.changeId)).toMatchObject({
      undoneBy: undo.changeId,
    });
    expect((await d.getItem(user.userId, world.items.drill.id)).name).toBe('Drill');
  });

  // inferred: the plan marks redo as inferred ("R4 does not say").
  test('R4 undoing the undo re-applies the original write', async () => {
    const { user, world } = await setup();
    const edit = await d.updateItem(user.agent, world.items.drill.id, { name: 'Impact drill' });
    const afterEdit = await snapshot(user.userId, world.ids);
    const undo = await d.undoChange(user.agent, edit.changeId);
    await d.undoChange(user.agent, undo.changeId);
    expect(await snapshot(user.userId, world.ids)).toEqual(afterEdit);
  });
});

// Plan, web routes: a restored item takes its location and area from its container as the container
// stands at undo time.
describe('R4 undo restores an item into its container where the container is now', () => {
  test('R4 move item to another location, move its container to another area, undo the item move', async () => {
    const { user, world } = await setup();
    const { drill } = world.items;
    const { bin1, garage, shed } = world.places;
    const x = await d.moveItems(user.agent, [drill.id], world.places.cabin.id);
    await d.updatePlace(user.agent, bin1.id, { parentId: shed.id });

    await d.undoChange(user.agent, x.changeId);

    expect(await d.getItem(user.userId, drill.id)).toMatchObject({
      placeId: bin1.id,
      path: 'Cabin › Shed › Bin 1',
    });
    const tree = await d.listPlaces(user.userId);
    // Garage holds neither Bin 1 nor any item now; Bin 1 holds Drill and Saw. Both itemCount readings agree.
    expect({
      garage: findInTree(tree, garage.id)?.itemCount,
      bin1: findInTree(tree, bin1.id)?.itemCount,
    }).toEqual({ garage: 0, bin1: 2 });
    expect((await d.getPlace(user.userId, garage.id)).items.map((i) => i.id)).not.toContain(drill.id);
  });

  // The item's pre-move row names Garage as its derived area; the undo restores it into Bin 1 and takes
  // Bin 1's current area, so the deleted Garage is not referenced and the undo is not a CONFLICT.
  test('R4 same, with the original area deleted before the undo: the undo succeeds and the item follows the container', async () => {
    const { user, world } = await setup();
    const { drill, saw } = world.items;
    const { bin1, bin2, garage, shed } = world.places;
    const x = await d.moveItems(user.agent, [drill.id], world.places.cabin.id);
    await d.updatePlace(user.agent, bin1.id, { parentId: shed.id });
    await d.deletePlace(user.agent, bin2.id);
    await d.deletePlace(user.agent, garage.id);

    await d.undoChange(user.agent, x.changeId);

    for (const id of [drill.id, saw.id]) {
      expect(await d.getItem(user.userId, id)).toMatchObject({
        placeId: bin1.id,
        path: 'Cabin › Shed › Bin 1',
      });
    }
    expect((await d.getPlace(user.userId, bin1.id)).items.map((i) => i.id).sort()).toEqual(
      [drill.id, saw.id].sort()
    );
    const tree = await d.listPlaces(user.userId);
    expect(findInTree(tree, garage.id)).toBeUndefined();
    expect(findInTree(tree, bin1.id)?.itemCount).toBe(2);
  });
});

describe('R4 undo conflicts: CONFLICT and nothing changes', () => {
  test('R4 undoing the same change twice', async () => {
    const { user, world } = await setup();
    const edit = await d.updateItem(user.agent, world.items.drill.id, { name: 'Impact drill' });
    await d.undoChange(user.agent, edit.changeId);
    const before = await fullState(user.userId, world.ids);

    await expectCode(d.undoChange(user.agent, edit.changeId), 'CONFLICT', 'changeId');
    expect(await fullState(user.userId, world.ids)).toEqual(before);
  });

  test('R4 undoing a change whose row was edited since', async () => {
    const { user, world } = await setup();
    const first = await d.updateItem(user.agent, world.items.drill.id, { name: 'Impact drill' });
    await d.updateItem(user.web, world.items.drill.id, { description: 'Edited on the web' });
    const before = await fullState(user.userId, world.ids);

    await expectCode(d.undoChange(user.agent, first.changeId), 'CONFLICT', 'changeId');
    expect(await fullState(user.userId, world.ids)).toEqual(before);
  });

  test('R4 undoing a batch where only one of its rows was edited since', async () => {
    const { user, world } = await setup();
    const move = await d.moveItems(
      user.agent,
      [world.items.drill.id, world.items.saw.id],
      world.places.office.id
    );
    await d.setItemState(user.agent, world.items.saw.id, { state: 'SOLD' });
    const before = await fullState(user.userId, world.ids);

    await expectCode(d.undoChange(user.agent, move.changeId), 'CONFLICT', 'changeId');
    expect(await fullState(user.userId, world.ids)).toEqual(before);
  });

  test('R4 move items out of a bin, delete the bin, undo the move', async () => {
    const { user, world } = await setup();
    const move = await d.moveItems(
      user.agent,
      [world.items.drill.id, world.items.saw.id],
      world.places.bin2.id
    );
    await d.deletePlace(user.agent, world.places.bin1.id);
    const before = await fullState(user.userId, world.ids);

    await expectCode(d.undoChange(user.agent, move.changeId), 'CONFLICT', 'changeId');
    expect(await fullState(user.userId, world.ids)).toEqual(before);
    expect((await d.getItem(user.userId, world.items.drill.id)).placeId).toBe(world.places.bin2.id);
  });

  test('R4 undoing the creation of a place that now holds items', async () => {
    const { user, world } = await setup();
    const created = await d.createPlace(user.agent, {
      kind: 'container',
      name: 'Bin 3',
      parentId: world.places.garage.id,
    });
    await d.moveItems(user.agent, [world.items.lamp.id], created.place.id);
    const ids = withCreated(world.ids, { places: [created.place.id] });
    const before = await fullState(user.userId, ids);

    // inferred: undo would soft-delete a place with live contents, which R5 forbids, so CONFLICT.
    await expectCode(d.undoChange(user.agent, created.changeId), 'CONFLICT', 'changeId');
    expect(await fullState(user.userId, ids)).toEqual(before);
  });

  test('R4 undoing the delete of a container whose area was deleted since', async () => {
    const { user, world } = await setup();
    const loft = await d.createPlace(user.agent, {
      kind: 'area',
      name: 'Loft',
      parentId: world.places.cabin.id,
    });
    const box = await d.createPlace(user.agent, {
      kind: 'container',
      name: 'Box',
      parentId: loft.place.id,
    });
    const delBox = await d.deletePlace(user.agent, box.place.id);
    await d.deletePlace(user.agent, loft.place.id);
    const ids = withCreated(world.ids, { places: [loft.place.id, box.place.id] });
    const before = await fullState(user.userId, ids);

    await expectCode(d.undoChange(user.agent, delBox.changeId), 'CONFLICT', 'changeId');
    expect(await fullState(user.userId, ids)).toEqual(before);
  });

  // inferred: redo (plan: "R4 does not say") obeys the same deleted-reference rule as undo.
  test('R4 redoing an attachFile after its item was deleted', async () => {
    const { user, world } = await setup();
    const attach = await d.attachFile(user.agent, world.items.saw.id, {
      kind: 'photo',
      bytes: PNG,
      mimeType: 'image/png',
    });
    const undo = await d.undoChange(user.agent, attach.changeId);
    await d.deleteItem(user.agent, world.items.saw.id);
    const before = await fullState(user.userId, world.ids);

    await expectCode(d.undoChange(user.agent, undo.changeId), 'CONFLICT', 'changeId');
    expect(await fullState(user.userId, world.ids)).toEqual(before);
  });

  // inferred: the plan marks redo as inferred.
  test('R4 redoing an attachFile lists the file on the item again', async () => {
    const { user, world } = await setup();
    const attach = await d.attachFile(user.agent, world.items.saw.id, {
      kind: 'photo',
      bytes: PNG,
      mimeType: 'image/png',
    });
    const undo = await d.undoChange(user.agent, attach.changeId);
    expect((await d.getItem(user.userId, world.items.saw.id)).files).toEqual([]);
    await d.undoChange(user.agent, undo.changeId);
    expect((await d.getItem(user.userId, world.items.saw.id)).files.map((f) => f.id)).toEqual([
      attach.file.id,
    ]);
  });

  test('R4 undo of an attachFile leaves the item without the file', async () => {
    const { user, world } = await setup();
    const r = await d.attachFile(user.agent, world.items.saw.id, {
      kind: 'photo',
      bytes: PNG,
      mimeType: 'image/png',
    });
    expect((await d.getItem(user.userId, world.items.saw.id)).files.map((f) => f.id)).toEqual([
      r.file.id,
    ]);
    await d.undoChange(user.agent, r.changeId);
    expect((await d.getItem(user.userId, world.items.saw.id)).files).toEqual([]);
  });
});

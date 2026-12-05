import { createTestUser, type Actor } from '../../support/users';
import {
  allChanges,
  buildWorld,
  d,
  expectCode,
  findInTree,
  fullState,
  normalize,
  treeIds,
  type World,
} from '../../support/domain';

// R5: deleteItem and deletePlace set deletedAt; deleted rows are excluded from every read and are
// restorable through undoChange. A place with live contents cannot be deleted (CONFLICT).

async function setup() {
  const user = await createTestUser();
  const world = await buildWorld(user.agent);
  return { user, world };
}

describe('R5 deleted items are excluded from every read and restored by undo', () => {
  test('R5 deleteItem: getItem NOT_FOUND, absent from its place and counts; undo restores it', async () => {
    const { user, world } = await setup();
    const { drill, saw } = world.items;
    const { bin1 } = world.places;
    const itemBefore = normalize(await d.getItem(user.userId, drill.id));
    const countBefore = findInTree(await d.listPlaces(user.userId), bin1.id)?.itemCount;
    expect(countBefore).toBe(2);

    const del = await d.deleteItem(user.agent, drill.id);

    await expectCode(d.getItem(user.userId, drill.id), 'NOT_FOUND');
    expect((await d.getPlace(user.userId, bin1.id)).items.map((i) => i.id)).toEqual([saw.id]);
    expect(findInTree(await d.listPlaces(user.userId), bin1.id)?.itemCount).toBe(1);
    // inferred: R2 makes a deleted ID NOT_FOUND everywhere, getHistory filters included.
    await expectCode(d.getHistory(user.userId, { itemId: drill.id }), 'NOT_FOUND');
    // The deletion itself stays in the unfiltered history.
    expect((await allChanges(user.userId))[0]).toMatchObject({
      changeId: del.changeId,
      kind: 'deleteItem',
    });

    await d.undoChange(user.agent, del.changeId);

    expect(normalize(await d.getItem(user.userId, drill.id))).toEqual(itemBefore);
    expect((await d.getPlace(user.userId, bin1.id)).items.map((i) => i.id).sort()).toEqual(
      [drill.id, saw.id].sort()
    );
    expect(findInTree(await d.listPlaces(user.userId), bin1.id)?.itemCount).toBe(2);
  });

  test('R5 a deleted item cannot be written', async () => {
    const { user, world } = await setup();
    await d.deleteItem(user.agent, world.items.lamp.id);
    await expectCode(d.deleteItem(user.agent, world.items.lamp.id), 'NOT_FOUND');
    await expectCode(d.updateItem(user.agent, world.items.lamp.id, { name: 'x' }), 'NOT_FOUND');
  });
});

describe('R5 deleted places are excluded from every read and restored by undo', () => {
  test('R5 deletePlace: getPlace NOT_FOUND, absent from its parent and the tree; undo restores it', async () => {
    const { user, world } = await setup();
    const { garage, bin1, bin2 } = world.places;
    const placeBefore = normalize(await d.getPlace(user.userId, bin2.id));
    const treeBefore = normalize(await d.listPlaces(user.userId));

    const del = await d.deletePlace(user.agent, bin2.id);

    await expectCode(d.getPlace(user.userId, bin2.id), 'NOT_FOUND');
    expect((await d.getPlace(user.userId, garage.id)).children.map((p) => p.id)).toEqual([bin1.id]);
    expect(treeIds(await d.listPlaces(user.userId))).not.toContain(bin2.id);
    await expectCode(d.getHistory(user.userId, { placeId: bin2.id }), 'NOT_FOUND');
    await expectCode(d.moveItems(user.agent, [world.items.lamp.id], bin2.id), 'NOT_FOUND');

    await d.undoChange(user.agent, del.changeId);

    expect(normalize(await d.getPlace(user.userId, bin2.id))).toEqual(placeBefore);
    expect(normalize(await d.listPlaces(user.userId))).toEqual(treeBefore);
  });

  test('R5 a place whose items are all deleted can be deleted (deleted contents are not live)', async () => {
    const { user, world } = await setup();
    await d.deleteItem(user.agent, world.items.lamp.id);
    await d.deletePlace(user.agent, world.places.office.id);
    await expectCode(d.getPlace(user.userId, world.places.office.id), 'NOT_FOUND');
  });
});

describe('R5 a place with live contents cannot be deleted: CONFLICT, nothing changes', () => {
  const cases = [
    { name: 'container holding items', place: 'bin1' },
    { name: 'area holding containers', place: 'garage' },
    { name: 'area holding items directly', place: 'office' },
    { name: 'location holding areas', place: 'home' },
  ] as const;

  test.each(cases)('R5 deletePlace on a $name', async ({ place }) => {
    const { user, world } = await setup();
    const before = await fullState(user.userId, world.ids);
    await expectCode(d.deletePlace(user.agent, world.places[place].id), 'CONFLICT', 'placeId');
    expect(await fullState(user.userId, world.ids)).toEqual(before);
  });

  // Input limits: CONFLICT while anything live is under the place, empty or not.
  const only: Array<{
    name: string;
    build: (a: Actor, w: World) => Promise<{ target: string; places: string[]; items: string[] }>;
  }> = [
    {
      name: 'location whose only content is one direct item',
      build: async (a) => {
        const loc = (await d.createPlace(a, { kind: 'location', name: 'Flat' })).place;
        const { items } = await d.addItems(a, [{ name: 'Sofa', placeId: loc.id }]);
        return { target: loc.id, places: [loc.id], items: items.map((i) => i.id) };
      },
    },
    {
      name: 'location whose only content is an empty area',
      build: async (_a, w) => ({ target: w.places.cabin.id, places: [], items: [] }),
    },
    {
      name: 'area whose only content is an empty container',
      build: async (a, w) => {
        const attic = (await d.createPlace(a, { kind: 'area', name: 'Attic', parentId: w.places.home.id }))
          .place;
        const crate = (
          await d.createPlace(a, { kind: 'container', name: 'Crate', parentId: attic.id })
        ).place;
        return { target: attic.id, places: [attic.id, crate.id], items: [] };
      },
    },
  ];

  test.each(only)('R5 deletePlace on a $name', async ({ build }) => {
    const { user, world } = await setup();
    const extra = await build(user.agent, world);
    const ids = {
      places: [...world.ids.places, ...extra.places],
      items: [...world.ids.items, ...extra.items],
    };
    const before = await fullState(user.userId, ids);
    await expectCode(d.deletePlace(user.agent, extra.target), 'CONFLICT', 'placeId');
    expect(await fullState(user.userId, ids)).toEqual(before);
  });
});

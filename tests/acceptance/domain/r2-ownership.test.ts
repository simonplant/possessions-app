import { createTestUser, type TestUser } from '../../support/users';
import {
  allChanges,
  buildWorld,
  d,
  fullState,
  PNG,
  rejection,
  treeIds,
  type DomainErrorShape,
  type World,
} from '../../support/domain';

// R2: any referenced ID that is absent, deleted, or owned by another user returns NOT_FOUND,
// writes nothing, and no response reveals whether another user's ID exists.

type IdKind = 'place' | 'item' | 'change';
type Fx = {
  me: TestUser;
  world: World;
  other: TestUser;
  otherWorld: World;
  bad: Record<IdKind, Array<{ variant: string; id: string }>>;
};

async function fixture(): Promise<Fx> {
  const me = await createTestUser();
  const other = await createTestUser();
  const world = await buildWorld(me.agent);
  const otherWorld = await buildWorld(other.agent);

  const gonePlace = (
    await d.createPlace(me.agent, { kind: 'area', name: 'Gone', parentId: world.places.home.id })
  ).place;
  await d.deletePlace(me.agent, gonePlace.id);
  const {
    items: [goneItem],
  } = await d.addItems(me.agent, [{ name: 'Gone item', placeId: world.places.office.id }]);
  await d.deleteItem(me.agent, goneItem.id);
  const otherChange = await d.updateItem(other.agent, otherWorld.items.lamp.id, { name: 'Lamp 2' });

  // Input limits: an ID that is not a well-formed UUID is NOT_FOUND, never a database error. The padded
  // variants wrap one of the caller's own live IDs, so only exact matching keeps them NOT_FOUND.
  const absent = (live: string) => [
    { variant: 'absent', id: crypto.randomUUID() },
    { variant: 'malformed', id: 'not-a-uuid' },
    { variant: "'x' + live id", id: `x${live}` },
    { variant: "live id + 'x'", id: `${live}x` },
  ];
  const myChange = (await d.getHistory(me.userId, { limit: 1 })).changes[0].changeId;
  return {
    me,
    world,
    other,
    otherWorld,
    bad: {
      place: [
        ...absent(world.places.garage.id),
        { variant: 'deleted', id: gonePlace.id },
        { variant: "other user's", id: otherWorld.places.garage.id },
      ],
      item: [
        ...absent(world.items.saw.id),
        { variant: 'deleted', id: goneItem.id },
        { variant: "other user's", id: otherWorld.items.drill.id },
      ],
      // Changes are never deleted, so a change ID has no "deleted" variant.
      change: [...absent(myChange), { variant: "other user's", id: otherChange.changeId }],
    },
  };
}

// Error fields: NOT_FOUND names the ID input. `fields` lists the accepted names; one entry unless inferred.
const cases: Array<{
  fn: string;
  kind: IdKind;
  fields: string[];
  call: (fx: Fx, id: string) => Promise<unknown>;
}> = [
  {
    fn: 'createPlace parentId',
    kind: 'place',
    fields: ['parentId'],
    call: (fx, id) => d.createPlace(fx.me.agent, { kind: 'container', name: 'Box', parentId: id }),
  },
  {
    fn: 'updatePlace placeId',
    kind: 'place',
    fields: ['placeId'],
    call: (fx, id) => d.updatePlace(fx.me.agent, id, { name: 'Renamed' }),
  },
  {
    fn: 'updatePlace parentId',
    kind: 'place',
    fields: ['parentId'],
    call: (fx, id) => d.updatePlace(fx.me.agent, fx.world.places.bin2.id, { parentId: id }),
  },
  {
    fn: 'deletePlace',
    kind: 'place',
    fields: ['placeId'],
    call: (fx, id) => d.deletePlace(fx.me.agent, id),
  },
  {
    fn: 'addItems placeId (one bad entry in a batch)',
    kind: 'place',
    // inferred: `items.N` counts from 0 (plan: "items.3.name").
    fields: ['items.1.placeId'],
    call: (fx, id) =>
      d.addItems(fx.me.agent, [
        { name: 'Valid', placeId: fx.world.places.office.id },
        { name: 'Bad', placeId: id },
      ]),
  },
  {
    fn: 'updateItem',
    kind: 'item',
    fields: ['itemId'],
    call: (fx, id) => d.updateItem(fx.me.agent, id, { name: 'Renamed' }),
  },
  {
    fn: 'moveItems itemIds (one bad ID in a batch)',
    kind: 'item',
    // inferred: the plan's NOT_FOUND list has no entry for an ID inside itemIds; the input or its index.
    fields: ['itemIds', 'itemIds.1'],
    call: (fx, id) =>
      d.moveItems(fx.me.agent, [fx.world.items.drill.id, id], fx.world.places.office.id),
  },
  {
    fn: 'moveItems toPlaceId',
    kind: 'place',
    fields: ['toPlaceId'],
    call: (fx, id) => d.moveItems(fx.me.agent, [fx.world.items.drill.id], id),
  },
  {
    fn: 'setItemState',
    kind: 'item',
    fields: ['itemId'],
    call: (fx, id) => d.setItemState(fx.me.agent, id, { state: 'SOLD' }),
  },
  {
    fn: 'deleteItem',
    kind: 'item',
    fields: ['itemId'],
    call: (fx, id) => d.deleteItem(fx.me.agent, id),
  },
  {
    fn: 'attachFile',
    kind: 'item',
    fields: ['itemId'],
    call: (fx, id) =>
      d.attachFile(fx.me.agent, id, { kind: 'photo', bytes: PNG, mimeType: 'image/png' }),
  },
  {
    fn: 'undoChange',
    kind: 'change',
    fields: ['changeId'],
    call: (fx, id) => d.undoChange(fx.me.agent, id),
  },
  { fn: 'getItem', kind: 'item', fields: ['itemId'], call: (fx, id) => d.getItem(fx.me.userId, id) },
  {
    fn: 'getPlace',
    kind: 'place',
    fields: ['placeId'],
    call: (fx, id) => d.getPlace(fx.me.userId, id),
  },
  {
    fn: 'getHistory itemId',
    kind: 'item',
    fields: ['itemId'],
    call: (fx, id) => d.getHistory(fx.me.userId, { itemId: id }),
  },
  {
    fn: 'getHistory placeId',
    kind: 'place',
    fields: ['placeId'],
    call: (fx, id) => d.getHistory(fx.me.userId, { placeId: id }),
  },
];

async function bothStates(fx: Fx) {
  const myIds = {
    places: [...fx.world.ids.places, ...fx.bad.place.map((b) => b.id).filter(isUuid)],
    items: [...fx.world.ids.items, ...fx.bad.item.map((b) => b.id).filter(isUuid)],
  };
  return {
    mine: await fullState(fx.me.userId, myIds),
    theirs: await fullState(fx.other.userId, fx.otherWorld.ids),
  };
}
const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

describe('R2 ownership: every domain function × {absent, deleted, other user’s} ID', () => {
  test.each(cases)(
    'R2 $fn: NOT_FOUND naming the ID for every variant, one indistinguishable error, nothing written',
    async ({ kind, fields, call }) => {
      const fx = await fixture();
      const before = await bothStates(fx);

      const errors: Array<{ variant: string } & DomainErrorShape> = [];
      for (const { variant, id } of fx.bad[kind]) {
        const e = await rejection(call(fx, id));
        errors.push({
          variant,
          code: e.code,
          field: e.field,
          message: e.message.split(id).join('<id>'),
        });
      }

      expect(errors.map(({ variant, code }) => ({ variant, code }))).toEqual(
        fx.bad[kind].map(({ variant }) => ({ variant, code: 'NOT_FOUND' }))
      );
      for (const { variant, field } of errors) {
        expect({ variant, field: fields.includes(field ?? '') ? fields[0] : field }).toEqual({
          variant,
          field: fields[0],
        });
      }
      const shapes = errors.map(({ code, field, message }) => ({ code, field, message }));
      for (const s of shapes) expect(s).toEqual(shapes[0]);
      expect(await bothStates(fx)).toEqual(before);
    }
  );
});

describe('R2 ownership: unfiltered reads never include another user’s rows', () => {
  test('R2 listPlaces and getHistory return only the caller’s places and changes', async () => {
    const fx = await fixture();
    const myPlaces = treeIds(await d.listPlaces(fx.me.userId));
    const theirPlaces = treeIds(await d.listPlaces(fx.other.userId));
    expect(myPlaces.sort()).toEqual([...fx.world.ids.places].sort());
    expect(theirPlaces.sort()).toEqual([...fx.otherWorld.ids.places].sort());

    const mine = new Set((await allChanges(fx.me.userId)).map((c) => c.changeId));
    const theirs = (await allChanges(fx.other.userId)).map((c) => c.changeId);
    expect(theirs.filter((id) => mine.has(id))).toEqual([]);
  });

  test('R2 getPlace lists only the caller’s children and items', async () => {
    const fx = await fixture();
    const bin1 = await d.getPlace(fx.me.userId, fx.world.places.bin1.id);
    expect(bin1.items.map((i) => i.id).sort()).toEqual(
      [fx.world.items.drill.id, fx.world.items.saw.id].sort()
    );
    const garage = await d.getPlace(fx.me.userId, fx.world.places.garage.id);
    expect(garage.children.map((p) => p.id).sort()).toEqual(
      [fx.world.places.bin1.id, fx.world.places.bin2.id].sort()
    );
  });
});

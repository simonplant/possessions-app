import { createTestUser, type Actor, type TestUser } from '../../support/users';
import {
  buildWorld,
  d,
  expectCode,
  fullState,
  invalid,
  PNG,
  snapshot,
  type FileKind,
  type HistoryQuery,
  type ItemFields,
  type World,
} from '../../support/domain';

// R7 write semantics, plan-w2 "Input limits": every violation is INVALID_INPUT with `field` naming the input
// (nested as `details.address`), and nothing is written. `field` is asserted where the plan determines it.

const robot = (a: Actor) => invalid<Actor>({ ...a, actorType: 'robot' });
const chars = (n: number) => 'a'.repeat(n);
const photo = { kind: 'photo' as FileKind, bytes: PNG, mimeType: 'image/png' };

type Row = {
  name: string;
  call: (u: TestUser, w: World) => Promise<unknown>;
  field?: string;
};

const rows: Row[] = [
  // createPlace
  {
    // inferred: field names the unknown key.
    name: 'createPlace with an unknown key',
    call: (u) => d.createPlace(u.agent, invalid({ kind: 'location', name: 'X', foo: 1 })),
    field: 'foo',
  },
  {
    // inferred: `address` is a location detail (plan: `address?: string /* location */`).
    name: 'createPlace area with details.address',
    call: (u, w) =>
      d.createPlace(u.agent, {
        kind: 'area',
        name: 'X',
        parentId: w.places.home.id,
        details: { address: '1 Elm St' },
      }),
    field: 'details.address',
  },
  {
    name: 'createPlace with details.description: 5',
    call: (u) =>
      d.createPlace(u.agent, {
        kind: 'location',
        name: 'X',
        details: invalid({ description: 5 }),
      }),
    field: 'details.description',
  },
  {
    name: 'createPlace with details.description of 10 001 characters',
    call: (u) =>
      d.createPlace(u.agent, {
        kind: 'location',
        name: 'X',
        details: { description: chars(10_001) },
      }),
    field: 'details.description',
  },
  {
    name: 'createPlace with details: 5',
    call: (u) => d.createPlace(u.agent, { kind: 'location', name: 'X', details: invalid(5) }),
    field: 'details',
  },
  {
    name: 'createPlace with a name of 256 characters',
    call: (u) => d.createPlace(u.agent, { kind: 'location', name: chars(256) }),
    field: 'name',
  },
  // Error fields: a non-object top-level argument names itself.
  {
    name: 'createPlace with null input',
    call: (u) => d.createPlace(u.agent, invalid(null)),
    field: 'place',
  },
  {
    name: "createPlace with input 'x'",
    call: (u) => d.createPlace(u.agent, invalid('x')),
    field: 'place',
  },
  {
    // inferred: Error fields name `actor` for a non-object actor; an invalid actorType names it too.
    name: "createPlace by actorType 'robot'",
    call: (u) => d.createPlace(robot(u.agent), { kind: 'location', name: 'X' }),
    field: 'actor',
  },
  {
    name: 'createPlace with a null actor',
    call: () => d.createPlace(invalid(null), { kind: 'location', name: 'X' }),
    field: 'actor',
  },
  {
    name: 'deleteItem with actor 5',
    call: (_u, w) => d.deleteItem(invalid(5), w.items.lamp.id),
    field: 'actor',
  },
  {
    // inferred: as createPlace by actorType 'robot'.
    name: "moveItems by actorType 'robot'",
    call: (u, w) => d.moveItems(robot(u.agent), [w.items.lamp.id], w.places.shed.id),
    field: 'actor',
  },
  {
    name: 'updatePlace with null input',
    call: (u, w) => d.updatePlace(u.agent, w.places.garage.id, invalid(null)),
    field: 'fields',
  },
  {
    name: 'setItemState with null input',
    call: (u, w) => d.setItemState(u.agent, w.items.saw.id, invalid(null)),
    field: 'state',
  },
  {
    name: 'setItemState with input 5',
    call: (u, w) => d.setItemState(u.agent, w.items.saw.id, invalid(5)),
    field: 'state',
  },
  {
    name: 'addItems with null input',
    call: (u) => d.addItems(u.agent, invalid(null)),
    field: 'items',
  },
  {
    name: 'addItems with an object instead of an array',
    call: (u) => d.addItems(u.agent, invalid({ name: 'X' })),
    field: 'items',
  },
  {
    // inferred: `items.N` counts from 0 (plan: "items.3.name").
    name: 'addItems with a non-object entry',
    call: (u) => d.addItems(u.agent, [{ name: 'Valid' }, invalid(5)]),
    field: 'items.1',
  },
  {
    name: 'moveItems with null itemIds',
    call: (u, w) => d.moveItems(u.agent, invalid(null), w.places.shed.id),
    field: 'itemIds',
  },
  {
    name: 'moveItems with a string for itemIds',
    call: (u, w) => d.moveItems(u.agent, invalid(w.items.lamp.id), w.places.shed.id),
    field: 'itemIds',
  },

  // updatePlace, updateItem: nothing to change, non-object input
  {
    name: 'updatePlace with {}',
    call: (u, w) => d.updatePlace(u.agent, w.places.garage.id, {}),
  },
  {
    name: 'updatePlace container with details: {}',
    call: (u, w) => d.updatePlace(u.agent, w.places.bin1.id, { details: {} }),
  },
  { name: 'updateItem with {}', call: (u, w) => d.updateItem(u.agent, w.items.drill.id, {}) },
  {
    name: 'updateItem with null input',
    call: (u, w) => d.updateItem(u.agent, w.items.drill.id, invalid(null)),
    field: 'fields',
  },

  // updateItem text and date limits
  {
    name: 'updateItem name of 256 characters',
    call: (u, w) => d.updateItem(u.agent, w.items.drill.id, { name: chars(256) }),
    field: 'name',
  },
  {
    name: 'updateItem notes: 5',
    call: (u, w) => d.updateItem(u.agent, w.items.drill.id, { notes: 5 }),
    field: 'notes',
  },
  {
    name: 'updateItem category of 101 characters',
    call: (u, w) => d.updateItem(u.agent, w.items.drill.id, { category: chars(101) }),
    field: 'category',
  },
  {
    name: 'updateItem description of 10 001 characters',
    call: (u, w) => d.updateItem(u.agent, w.items.drill.id, { description: chars(10_001) }),
    field: 'description',
  },
  {
    name: "updateItem purchaseDate '2027-02-30'",
    call: (u, w) => d.updateItem(u.agent, w.items.drill.id, { purchaseDate: '2027-02-30' }),
    field: 'purchaseDate',
  },

  // setItemState
  {
    name: "setItemState dueDate '2027-02-30'",
    call: (u, w) =>
      d.setItemState(u.agent, w.items.saw.id, { state: 'LOANED', dueDate: '2027-02-30' }),
    field: 'dueDate',
  },
  {
    name: "setItemState dueDate '15/01/2027'",
    call: (u, w) =>
      d.setItemState(u.agent, w.items.saw.id, { state: 'LOANED', dueDate: '15/01/2027' }),
    field: 'dueDate',
  },
  {
    name: 'setItemState counterparty of 256 characters',
    call: (u, w) =>
      d.setItemState(u.agent, w.items.saw.id, { state: 'LOANED', counterparty: chars(256) }),
    field: 'counterparty',
  },

  // attachFile
  {
    // inferred: field names the unknown key.
    name: 'attachFile with an unknown key',
    call: (u, w) => d.attachFile(u.agent, w.items.drill.id, invalid({ ...photo, foo: 1 })),
    field: 'foo',
  },
  {
    name: 'attachFile filename: 5',
    call: (u, w) => d.attachFile(u.agent, w.items.drill.id, { ...photo, filename: invalid(5) }),
    field: 'filename',
  },
  {
    name: "attachFile filename ''",
    call: (u, w) => d.attachFile(u.agent, w.items.drill.id, { ...photo, filename: '' }),
    field: 'filename',
  },
  {
    name: 'attachFile filename of 256 characters',
    call: (u, w) =>
      d.attachFile(u.agent, w.items.drill.id, { ...photo, filename: `${chars(252)}.png` }),
    field: 'filename',
  },
  {
    name: 'attachFile with null input',
    call: (u, w) => d.attachFile(u.agent, w.items.drill.id, invalid(null)),
    field: 'file',
  },
  {
    // inferred: as createPlace by actorType 'robot'.
    name: "attachFile by actorType 'robot'",
    call: (u, w) => d.attachFile(robot(u.agent), w.items.drill.id, photo),
    field: 'actor',
  },

  // getHistory
  {
    // inferred: field names the unknown key.
    name: 'getHistory with an unknown key',
    call: (u) => d.getHistory(u.userId, invalid<HistoryQuery>({ foo: 1 })),
    field: 'foo',
  },
  {
    name: 'getHistory with a null query',
    call: (u) => d.getHistory(u.userId, invalid(null)),
    field: 'query',
  },
  {
    name: "getHistory with query 'x'",
    call: (u) => d.getHistory(u.userId, invalid('x')),
    field: 'query',
  },
  ...[0, -1, 101, 1.5].map((limit) => ({
    name: `getHistory limit ${limit}`,
    call: (u: TestUser) => d.getHistory(u.userId, { limit }),
    field: 'limit',
  })),
  {
    name: "getHistory since 'nope'",
    call: (u) => d.getHistory(u.userId, { since: 'nope' }),
    field: 'since',
  },
  ...['abc', '1abc', 'abc1'].map((cursor) => ({
    name: `getHistory cursor '${cursor}'`,
    call: (u: TestUser) => d.getHistory(u.userId, { cursor }),
    field: 'cursor',
  })),
];

describe('R7 input limits: INVALID_INPUT naming the field, nothing written', () => {
  test.each(rows)('R7 $name', async ({ call, field }) => {
    const user = await createTestUser();
    const world = await buildWorld(user.agent);
    const before = await fullState(user.userId, world.ids);
    await expectCode(call(user, world), 'INVALID_INPUT', field);
    expect(await fullState(user.userId, world.ids)).toEqual(before);
  });
});

describe('R7 input limits: the boundary values are accepted', () => {
  const accepted: Array<{ name: string; fields: ItemFields }> = [
    { name: 'name of 255 characters', fields: { name: chars(255) } },
    { name: 'category of 100 characters', fields: { category: chars(100) } },
    { name: 'description of 10 000 characters', fields: { description: chars(10_000) } },
  ];
  test.each(accepted)('R7 updateItem accepts a $name and reads it back', async ({ fields }) => {
    const user = await createTestUser();
    const world = await buildWorld(user.agent);
    const { item } = await d.updateItem(user.agent, world.items.drill.id, fields);
    expect(item).toMatchObject(fields);
    expect(await d.getItem(user.userId, world.items.drill.id)).toMatchObject(fields);
  });

  test('R7 getHistory accepts limit 100', async () => {
    const user = await createTestUser();
    await buildWorld(user.agent);
    const res = await d.getHistory(user.userId, { limit: 100 });
    // buildWorld makes 9 changes, all within one page of 100.
    expect(res.changes).toHaveLength(9);
  });

  // Error fields: an omitted query means {}.
  test('R7 getHistory with the query omitted returns the default page', async () => {
    const user = await createTestUser();
    await buildWorld(user.agent);
    const getHistory = d.getHistory as (userId: string) => ReturnType<typeof d.getHistory>;
    const res = await getHistory(user.userId);
    expect(res.changes.map((c) => c.changeId)).toEqual(
      (await d.getHistory(user.userId, {})).changes.map((c) => c.changeId)
    );
    expect(res.changes).toHaveLength(9);
  });
});

describe('R7 null clears an optional field', () => {
  test('R7 description set then null reads back null', async () => {
    const user = await createTestUser();
    const world = await buildWorld(user.agent);
    await d.updateItem(user.agent, world.items.drill.id, { description: '18V' });
    const { item } = await d.updateItem(user.agent, world.items.drill.id, { description: null });
    expect(item.description).toBeNull();
    expect((await d.getItem(user.userId, world.items.drill.id)).description).toBeNull();
  });

  // inferred: dueDate is not text, but clears with null like the optional text fields.
  test('R7 dueDate set then null reads back null', async () => {
    const user = await createTestUser();
    const world = await buildWorld(user.agent);
    await d.setItemState(user.agent, world.items.saw.id, {
      state: 'LOANED',
      dueDate: '2027-01-15',
    });
    const { item } = await d.setItemState(user.agent, world.items.saw.id, {
      state: 'LOANED',
      dueDate: invalid<string>(null),
    });
    expect(item.dueDate).toBeNull();
    expect((await d.getItem(user.userId, world.items.saw.id)).dueDate).toBeNull();
  });
});

describe('R7 an update with nothing to change records nothing and leaves undo intact (R4)', () => {
  const cases: Array<{
    name: string;
    first: (a: Actor, w: World) => Promise<{ changeId: string }>;
    empty: (a: Actor, w: World) => Promise<unknown>;
  }> = [
    {
      name: 'updatePlace(area, {})',
      first: (a, w) => d.updatePlace(a, w.places.garage.id, { name: 'Workshop' }),
      empty: (a, w) => d.updatePlace(a, w.places.garage.id, {}),
    },
    {
      name: 'updatePlace(container, { details: {} })',
      first: (a, w) => d.updatePlace(a, w.places.bin1.id, { details: { label: 'B1' } }),
      empty: (a, w) => d.updatePlace(a, w.places.bin1.id, { details: {} }),
    },
    {
      name: 'updateItem(item, {})',
      first: (a, w) => d.updateItem(a, w.items.drill.id, { name: 'Impact drill' }),
      empty: (a, w) => d.updateItem(a, w.items.drill.id, {}),
    },
  ];

  test.each(cases)('R7 $name: INVALID_INPUT, then undo of the prior write succeeds', async (c) => {
    const user = await createTestUser();
    const world = await buildWorld(user.agent);
    const original = await snapshot(user.userId, world.ids);
    const first = await c.first(user.agent, world);
    const before = await fullState(user.userId, world.ids);

    await expectCode(c.empty(user.agent, world), 'INVALID_INPUT');
    expect(await fullState(user.userId, world.ids)).toEqual(before);

    await d.undoChange(user.agent, first.changeId);
    expect(await snapshot(user.userId, world.ids)).toEqual(original);
  });
});

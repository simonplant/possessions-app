import { createTestUser, type Actor } from '../../support/users';
import {
  buildWorld,
  d,
  expectCode,
  findInTree,
  fullState,
  GIF,
  invalid,
  MAX_FILE_BYTES,
  pdfOfSize,
  PDF,
  PNG,
  TEXT,
  type FileKind,
  type ItemFields,
  type ItemState,
  type NewItem,
  type PlaceKind,
  type World,
} from '../../support/domain';

// R7 write semantics through src/domain. Paths are "Location › Area › Container" (plan, R6).

async function setup() {
  const user = await createTestUser();
  const world = await buildWorld(user.agent);
  return { user, world };
}

describe('R7 createPlace', () => {
  test('R7 creates each kind under its parent with a path', async () => {
    const { user, world } = await setup();
    const { place } = await d.createPlace(user.agent, {
      kind: 'container',
      name: 'Bin 3',
      parentId: world.places.garage.id,
      details: { label: 'B3', description: 'Blue lid' },
    });
    expect(place).toMatchObject({
      kind: 'container',
      name: 'Bin 3',
      parentId: world.places.garage.id,
      path: 'Home › Garage › Bin 3',
      label: 'B3',
      description: 'Blue lid',
    });
    expect(await d.getPlace(user.userId, place.id)).toMatchObject({
      place: { id: place.id },
      children: [],
      items: [],
    });
    expect(world.places.home).toMatchObject({ kind: 'location', parentId: null, path: 'Home' });
    expect(world.places.garage.path).toBe('Home › Garage');
  });

  const invalidPlaces: Array<{
    name: string;
    input: { kind: PlaceKind; name: string; parent?: 'home' | 'garage' | 'bin1' };
    field: string;
  }> = [
    {
      name: 'unknown kind',
      input: { kind: invalid<PlaceKind>('room'), name: 'X', parent: 'home' },
      field: 'kind',
    },
    // Input limits: name is 1–255 characters.
    { name: 'empty name', input: { kind: 'location', name: '' }, field: 'name' },
    // inferred: a whitespace-only name is empty.
    { name: 'whitespace name', input: { kind: 'location', name: '   ' }, field: 'name' },
    { name: 'area without parentId', input: { kind: 'area', name: 'X' }, field: 'parentId' },
    {
      name: 'container without parentId',
      input: { kind: 'container', name: 'X' },
      field: 'parentId',
    },
    // inferred: the hierarchy is fixed (location › area › container), so parents must be one level up.
    {
      name: 'location with a parent',
      input: { kind: 'location', name: 'X', parent: 'home' },
      field: 'parentId',
    },
    {
      name: 'area under an area',
      input: { kind: 'area', name: 'X', parent: 'garage' },
      field: 'parentId',
    },
    {
      name: 'area under a container',
      input: { kind: 'area', name: 'X', parent: 'bin1' },
      field: 'parentId',
    },
    {
      name: 'container under a location',
      input: { kind: 'container', name: 'X', parent: 'home' },
      field: 'parentId',
    },
    {
      name: 'container under a container',
      input: { kind: 'container', name: 'X', parent: 'bin1' },
      field: 'parentId',
    },
  ];

  test.each(invalidPlaces)(
    'R7 createPlace rejects $name: INVALID_INPUT, nothing written',
    async ({ input, field }) => {
      const { user, world } = await setup();
      const before = await fullState(user.userId, world.ids);
      const parentId = input.parent ? world.places[input.parent].id : undefined;
      await expectCode(
        d.createPlace(user.agent, { kind: input.kind, name: input.name, parentId }),
        'INVALID_INPUT',
        field
      );
      expect(await fullState(user.userId, world.ids)).toEqual(before);
    }
  );

  test('R7 an area stores and returns details.description', async () => {
    const { user, world } = await setup();
    const { place } = await d.createPlace(user.agent, {
      kind: 'area',
      name: 'Pantry',
      parentId: world.places.home.id,
      details: { description: 'Under the stairs' },
    });
    expect(place).toMatchObject({ kind: 'area', description: 'Under the stairs' });
    expect((await d.getPlace(user.userId, place.id)).place.description).toBe('Under the stairs');
  });
});

describe('R7 updatePlace', () => {
  test('R7 rename updates the place and the paths beneath it', async () => {
    const { user, world } = await setup();
    const { place } = await d.updatePlace(user.agent, world.places.garage.id, { name: 'Workshop' });
    expect(place).toMatchObject({ name: 'Workshop', path: 'Home › Workshop' });
    // inferred: path is derived on read, so a rename shows in descendants' and items' paths.
    expect((await d.getPlace(user.userId, world.places.bin1.id)).place.path).toBe(
      'Home › Workshop › Bin 1'
    );
    expect((await d.getItem(user.userId, world.items.drill.id)).path).toBe(
      'Home › Workshop › Bin 1'
    );
  });

  test('R7 moving a container carries its items’ derived location', async () => {
    const { user, world } = await setup();
    const { place } = await d.updatePlace(user.agent, world.places.bin1.id, {
      parentId: world.places.shed.id,
    });
    expect(place).toMatchObject({ parentId: world.places.shed.id, path: 'Cabin › Shed › Bin 1' });
    for (const item of [world.items.drill, world.items.saw]) {
      expect(await d.getItem(user.userId, item.id)).toMatchObject({
        placeId: world.places.bin1.id,
        path: 'Cabin › Shed › Bin 1',
      });
    }
    const garage = await d.getPlace(user.userId, world.places.garage.id);
    expect(garage.children.map((p) => p.id)).toEqual([world.places.bin2.id]);
  });

  // inferred: reparenting obeys the same one-level-up rule as createPlace.
  const badParents = [
    { name: 'container under a location', place: 'bin1', parent: 'cabin' },
    { name: 'area under a container', place: 'office', parent: 'bin2' },
    { name: 'location under a location', place: 'cabin', parent: 'home' },
  ] as const;
  test.each(badParents)(
    'R7 updatePlace rejects $name: INVALID_INPUT, nothing written',
    async ({ place, parent }) => {
      const { user, world } = await setup();
      const before = await fullState(user.userId, world.ids);
      await expectCode(
        d.updatePlace(user.agent, world.places[place].id, { parentId: world.places[parent].id }),
        'INVALID_INPUT',
        'parentId'
      );
      expect(await fullState(user.userId, world.ids)).toEqual(before);
    }
  );

  test('R7 updatePlace sets an area’s details.description and getPlace reads it back', async () => {
    const { user, world } = await setup();
    const { place } = await d.updatePlace(user.agent, world.places.office.id, {
      details: { description: 'Second floor' },
    });
    expect(place).toMatchObject({ kind: 'area', name: 'Office', description: 'Second floor' });
    expect((await d.getPlace(user.userId, world.places.office.id)).place).toMatchObject({
      name: 'Office',
      description: 'Second floor',
    });
  });

  test('R7 updatePlace replaces an area description set by createPlace', async () => {
    const { user, world } = await setup();
    const { place } = await d.createPlace(user.agent, {
      kind: 'area',
      name: 'Pantry',
      parentId: world.places.home.id,
      details: { description: 'Under the stairs' },
    });
    await d.updatePlace(user.agent, place.id, { details: { description: 'Behind the kitchen' } });
    expect((await d.getPlace(user.userId, place.id)).place.description).toBe('Behind the kitchen');
  });

  test('R7 updatePlace rejects an empty name', async () => {
    const { user, world } = await setup();
    await expectCode(
      d.updatePlace(user.agent, world.places.home.id, { name: '' }),
      'INVALID_INPUT',
      'name'
    );
  });
});

describe('R7 addItems', () => {
  test('R7 creates every item in one change, in any place kind', async () => {
    const { user, world } = await setup();
    const res = await d.addItems(user.agent, [
      {
        name: 'Hammer',
        placeId: world.places.bin2.id,
        category: 'Tools',
        quantity: 2,
        value: 25.5,
      },
      { name: 'Chair', placeId: world.places.office.id },
      { name: 'Car', placeId: world.places.home.id, state: 'LOANED' },
    ]);
    // inferred: items come back in input order.
    expect(res.items.map((i) => i.name)).toEqual(['Hammer', 'Chair', 'Car']);
    expect(res.items[0]).toMatchObject({
      placeId: world.places.bin2.id,
      path: 'Home › Garage › Bin 2',
      category: 'Tools',
      quantity: 2,
      value: 25.5,
    });
    expect(res.items[1]).toMatchObject({ placeId: world.places.office.id, path: 'Home › Office' });
    expect(res.items[2]).toMatchObject({
      placeId: world.places.home.id,
      path: 'Home',
      state: 'LOANED',
    });
    for (const item of res.items) {
      expect(await d.getItem(user.userId, item.id)).toMatchObject({ id: item.id, name: item.name });
    }
    // An item placed directly in a location is one of that location's items.
    expect((await d.getPlace(user.userId, world.places.home.id)).items.map((i) => i.id)).toEqual([
      res.items[2].id,
    ]);
  });

  // inferred: an omitted state is ACTIVE and an omitted quantity is 1.
  test('R7 defaults: state ACTIVE, quantity 1, no place', async () => {
    const { user } = await setup();
    const {
      items: [rug],
    } = await d.addItems(user.agent, [{ name: 'Rug' }]);
    expect(rug).toMatchObject({ name: 'Rug', state: 'ACTIVE', quantity: 1, placeId: null });
  });

  // The bad entry is second in the batch.
  // inferred: `items.N.x` counts from 0 (plan: "items.3.name").
  const invalidEntries: Array<{ name: string; entry: NewItem; field: string }> = [
    { name: 'empty name', entry: { name: '' }, field: 'items.1.name' },
    // inferred: whitespace-only is empty
    { name: 'whitespace name', entry: { name: '  ' }, field: 'items.1.name' },
    { name: 'missing name', entry: invalid<NewItem>({ quantity: 1 }), field: 'items.1.name' },
    { name: 'name of 256 characters', entry: { name: 'n'.repeat(256) }, field: 'items.1.name' },
    { name: 'quantity 0', entry: { name: 'X', quantity: 0 }, field: 'items.1.quantity' },
    { name: 'negative quantity', entry: { name: 'X', quantity: -1 }, field: 'items.1.quantity' },
    {
      name: 'fractional quantity',
      entry: { name: 'X', quantity: 1.5 },
      field: 'items.1.quantity',
    },
    // inferred: value is a non-negative USD amount
    { name: 'negative value', entry: { name: 'X', value: -1 }, field: 'items.1.value' },
    {
      name: 'retired state LISTED',
      entry: { name: 'X', state: invalid<ItemState>('LISTED') },
      field: 'items.1.state',
    },
    {
      name: 'retired state DRAFT',
      entry: { name: 'X', state: invalid<ItemState>('DRAFT') },
      field: 'items.1.state',
    },
    // Input limits: unknown keys are rejected.
    // inferred: field names the unknown key.
    {
      name: 'an unknown key beside a valid name',
      entry: invalid<NewItem>({ name: 'X', foo: 1 }),
      field: 'items.1.foo',
    },
  ];

  test.each(invalidEntries)(
    'R7 one invalid entry ($name) fails the whole call: INVALID_INPUT, nothing written',
    async ({ entry, field }) => {
      const { user, world } = await setup();
      const before = await fullState(user.userId, world.ids);
      await expectCode(
        d.addItems(user.agent, [{ name: 'Valid', placeId: world.places.bin2.id }, entry]),
        'INVALID_INPUT',
        field
      );
      expect(await fullState(user.userId, world.ids)).toEqual(before);
      expect((await d.getPlace(user.userId, world.places.bin2.id)).items).toEqual([]);
    }
  );

  test('R7 limit: 50 items in one call succeed', async () => {
    const { user } = await setup();
    const res = await d.addItems(
      user.agent,
      names(50).map((name) => ({ name }))
    );
    expect(res.items).toHaveLength(50);
  });

  test.each([
    { name: '0 items', count: 0 },
    { name: '51 items', count: 51 },
  ])('R7 limit: $name is INVALID_INPUT, nothing written', async ({ count }) => {
    const { user, world } = await setup();
    const before = await fullState(user.userId, world.ids);
    await expectCode(
      d.addItems(
        user.agent,
        names(count).map((name) => ({ name, placeId: world.places.bin2.id }))
      ),
      'INVALID_INPUT',
      'items'
    );
    expect(await fullState(user.userId, world.ids)).toEqual(before);
  });
});

const names = (n: number) => Array.from({ length: n }, (_, i) => `Item ${i + 1}`);

describe('R7 updateItem', () => {
  test('R7 changes only the given fields', async () => {
    const { user, world } = await setup();
    const before = await d.getItem(user.userId, world.items.drill.id);
    const { item } = await d.updateItem(user.agent, world.items.drill.id, {
      description: '18V',
      value: 99,
    });
    expect(item).toMatchObject({
      name: 'Drill',
      description: '18V',
      value: 99,
      quantity: before.quantity,
      state: before.state,
      placeId: world.places.bin1.id,
    });
    expect(await d.getItem(user.userId, world.items.drill.id)).toMatchObject({
      description: '18V',
      value: 99,
    });
  });

  test('R7 value can be cleared with null', async () => {
    const { user, world } = await setup();
    await d.updateItem(user.agent, world.items.drill.id, { value: 10 });
    const { item } = await d.updateItem(user.agent, world.items.drill.id, { value: null });
    expect(item.value).toBeNull();
  });

  // inferred: fields outside ItemFields (place, state, owner) are rejected rather than ignored.
  // Input limits: unknown keys are rejected.
  // inferred: field names the unknown key.
  const invalidUpdates: Array<{ name: string; fields: ItemFields; field: string }> = [
    { name: 'quantity 0', fields: { quantity: 0 }, field: 'quantity' },
    { name: 'empty name', fields: { name: '' }, field: 'name' },
    { name: 'state', fields: invalid<ItemFields>({ state: 'SOLD' }), field: 'state' },
    { name: 'placeId', fields: invalid<ItemFields>({ placeId: 'x' }), field: 'placeId' },
    {
      name: 'userId',
      fields: invalid<ItemFields>({ userId: crypto.randomUUID() }),
      field: 'userId',
    },
    {
      name: 'state beside a valid name',
      fields: invalid<ItemFields>({ name: 'Renamed', state: 'SOLD' }),
      field: 'state',
    },
  ];
  test.each(invalidUpdates)(
    'R7 updateItem rejects $name: INVALID_INPUT, nothing written',
    async ({ fields, field }) => {
      const { user, world } = await setup();
      const before = await fullState(user.userId, world.ids);
      await expectCode(
        d.updateItem(user.agent, world.items.drill.id, fields),
        'INVALID_INPUT',
        field
      );
      expect(await fullState(user.userId, world.ids)).toEqual(before);
    }
  );
});

describe('R7 moveItems', () => {
  test('R7 moves every item to any place kind in one change', async () => {
    const { user, world } = await setup();
    const res = await d.moveItems(
      user.agent,
      [world.items.drill.id, world.items.lamp.id],
      world.places.cabin.id
    );
    expect(res.items).toHaveLength(2);
    for (const id of [world.items.drill.id, world.items.lamp.id]) {
      expect(res.items).toContainEqual(
        expect.objectContaining({ id, placeId: world.places.cabin.id, path: 'Cabin' })
      );
      expect(await d.getItem(user.userId, id)).toMatchObject({ placeId: world.places.cabin.id });
    }
    expect((await d.getPlace(user.userId, world.places.bin1.id)).items.map((i) => i.id)).toEqual([
      world.items.saw.id,
    ]);
    expect((await d.getPlace(user.userId, world.places.office.id)).items).toEqual([]);
  });

  test('R7 one absent ID among valid ones fails the whole call: nothing moved', async () => {
    const { user, world } = await setup();
    const before = await fullState(user.userId, world.ids);
    await expectCode(
      d.moveItems(
        user.agent,
        [world.items.drill.id, world.items.saw.id, crypto.randomUUID()],
        world.places.shed.id
      ),
      'NOT_FOUND'
    );
    expect(await fullState(user.userId, world.ids)).toEqual(before);
  });

  test('R7 limits: 100 IDs succeed; 0 and 101 are INVALID_INPUT with nothing moved', async () => {
    const { user, world } = await setup();
    const add = async (n: number, offset: number) =>
      (
        await d.addItems(
          user.agent,
          names(n).map((name) => ({ name: `${name}+${offset}`, placeId: world.places.bin2.id }))
        )
      ).items;
    const ids = [...(await add(50, 0)), ...(await add(50, 50)), ...(await add(1, 100))].map(
      (i) => i.id
    );
    const all = { places: world.ids.places, items: [...world.ids.items, ...ids] };
    const before = await fullState(user.userId, all);

    await expectCode(d.moveItems(user.agent, [], world.places.shed.id), 'INVALID_INPUT', 'itemIds');
    await expectCode(d.moveItems(user.agent, ids, world.places.shed.id), 'INVALID_INPUT', 'itemIds');
    expect(await fullState(user.userId, all)).toEqual(before);

    const res = await d.moveItems(user.agent, ids.slice(0, 100), world.places.shed.id);
    expect(res.items).toHaveLength(100);
    expect((await d.getPlace(user.userId, world.places.shed.id)).items).toHaveLength(100);
  });
});

type PlaceKey = keyof World['places'];
type Counts = Partial<Record<PlaceKey, number>>;

describe('R7 listPlaces itemCount follows moved places (derived place columns)', () => {
  // `direct` counts items placed in the place itself; `rolledUp` also counts its descendants'.
  const cases: Array<{
    name: string;
    act: (a: Actor, w: World) => Promise<unknown>;
    direct: Counts;
    rolledUp: Counts;
    paths: Partial<Record<'drill' | 'lamp', string>>;
  }> = [
    {
      name: 'a container moved to another area of the same location',
      act: (a, w) => d.updatePlace(a, w.places.bin1.id, { parentId: w.places.office.id }),
      direct: { home: 0, garage: 0, office: 1, bin1: 2, bin2: 0 },
      rolledUp: { home: 3, garage: 0, office: 3, bin1: 2, bin2: 0 },
      paths: { drill: 'Home › Office › Bin 1' },
    },
    {
      name: 'an area moved to another location',
      act: (a, w) => d.updatePlace(a, w.places.garage.id, { parentId: w.places.cabin.id }),
      direct: { home: 0, garage: 0, office: 1, bin1: 2, bin2: 0, cabin: 0, shed: 0 },
      rolledUp: { home: 1, garage: 2, office: 1, bin1: 2, bin2: 0, cabin: 2, shed: 0 },
      paths: { drill: 'Cabin › Garage › Bin 1', lamp: 'Home › Office' },
    },
    {
      // The undone change never touched Lamp, so the undo succeeds (R4) and Lamp follows Bin 1 back.
      name: 'a container move undone after an item was moved into it',
      act: async (a, w) => {
        const move = await d.updatePlace(a, w.places.bin1.id, { parentId: w.places.office.id });
        await d.moveItems(a, [w.items.lamp.id], w.places.bin1.id);
        await d.undoChange(a, move.changeId);
      },
      direct: { home: 0, garage: 0, office: 0, bin1: 3, bin2: 0 },
      rolledUp: { home: 3, garage: 3, office: 0, bin1: 3, bin2: 0 },
      paths: { drill: 'Home › Garage › Bin 1', lamp: 'Home › Garage › Bin 1' },
    },
  ];

  test.each(cases)('R7 itemCount after $name', async ({ act, direct, rolledUp, paths }) => {
    const { user, world } = await setup();
    await act(user.agent, world);
    const tree = await d.listPlaces(user.userId);
    const keys = Object.keys(direct) as PlaceKey[];
    const actual = Object.fromEntries(
      keys.map((k) => [k, findInTree(tree, world.places[k].id)?.itemCount])
    );
    // Counts both readings agree on.
    const agreed = keys.filter((k) => direct[k] === rolledUp[k]);
    expect(Object.fromEntries(agreed.map((k) => [k, actual[k]]))).toEqual(
      Object.fromEntries(agreed.map((k) => [k, direct[k]]))
    );
    // inferred: the plan does not say whether itemCount is direct or rolled up; it must be one, consistently.
    expect([direct, rolledUp]).toContainEqual(actual);
    for (const [item, path] of Object.entries(paths)) {
      expect({ item, path: (await d.getItem(user.userId, world.items[item as 'drill'].id)).path }).toEqual(
        { item, path }
      );
    }
  });
});

describe('R7 setItemState', () => {
  const states: ItemState[] = ['LOANED', 'ACTIVE', 'SOLD', 'DONATED', 'DISPOSED', 'UNKNOWN'];
  test.each(states)('R7 sets state %s', async (state) => {
    const { user, world } = await setup();
    const { item } = await d.setItemState(user.agent, world.items.saw.id, { state });
    expect(item.state).toBe(state);
    expect((await d.getItem(user.userId, world.items.saw.id)).state).toBe(state);
  });

  test('R7 LOANED records note, counterparty and due date', async () => {
    const { user, world } = await setup();
    const { item } = await d.setItemState(user.agent, world.items.saw.id, {
      state: 'LOANED',
      note: 'For the deck',
      counterparty: 'Ana',
      dueDate: '2027-01-15',
    });
    const read = await d.getItem(user.userId, world.items.saw.id);
    for (const i of [item, read]) {
      // inferred: setItemState's `note` reads back as Item.stateNote.
      expect(i).toMatchObject({ state: 'LOANED', stateNote: 'For the deck', counterparty: 'Ana' });
      // inferred: dueDate reads back as the same calendar date, as a Date or an ISO string.
      const due = i.dueDate instanceof Date ? i.dueDate : new Date(String(i.dueDate));
      expect(due.toISOString().slice(0, 10)).toBe('2027-01-15');
    }
  });

  test.each(['LISTED', 'DRAFT', 'PACKED', 'IN_TRANSIT', 'STORED', 'loaned', ''])(
    'R7 rejects state "%s": INVALID_INPUT, nothing written',
    async (state) => {
      const { user, world } = await setup();
      const before = await fullState(user.userId, world.ids);
      await expectCode(
        d.setItemState(user.agent, world.items.saw.id, { state: invalid<ItemState>(state) }),
        'INVALID_INPUT',
        'state'
      );
      expect(await fullState(user.userId, world.ids)).toEqual(before);
    }
  );
});

describe('R7 attachFile', () => {
  test('R7 a photo is stored with a thumbnail and listed on the item', async () => {
    const { user, world } = await setup();
    const { file } = await d.attachFile(user.agent, world.items.drill.id, {
      kind: 'photo',
      bytes: PNG,
      mimeType: 'image/png',
      filename: 'drill.png',
    });
    expect(file).toMatchObject({
      kind: 'photo',
      mimeType: 'image/png',
      size: PNG.length,
      filename: 'drill.png',
      url: `/api/files/${file.id}`,
    });
    expect(file.thumbnailUrl).toEqual(expect.any(String));
    expect((await d.getItem(user.userId, world.items.drill.id)).files).toEqual([
      expect.objectContaining({ id: file.id, kind: 'photo' }),
    ]);
  });

  test('R7 a PDF receipt of exactly 10 MB is accepted', async () => {
    const { user, world } = await setup();
    const { file } = await d.attachFile(user.agent, world.items.drill.id, {
      kind: 'receipt',
      bytes: pdfOfSize(MAX_FILE_BYTES),
      mimeType: 'application/pdf',
    });
    // inferred: 10 MB is 10 × 1024 × 1024 bytes.
    expect(file).toMatchObject({
      kind: 'receipt',
      mimeType: 'application/pdf',
      size: MAX_FILE_BYTES,
    });
  });

  // Input limits: photos get a thumbnailUrl, PDFs none.
  const thumbnails = [
    { name: 'a PNG photo has one', kind: 'photo', bytes: PNG, mimeType: 'image/png', has: true },
    {
      name: 'a PDF receipt has none',
      kind: 'receipt',
      bytes: PDF,
      mimeType: 'application/pdf',
      has: false,
    },
  ] as const;
  test.each(thumbnails)('R7 thumbnailUrl: $name, on write and on read', async (row) => {
    const { user, world } = await setup();
    const { file } = await d.attachFile(user.agent, world.items.saw.id, {
      kind: row.kind,
      bytes: row.bytes,
      mimeType: row.mimeType,
    });
    const [read] = (await d.getItem(user.userId, world.items.saw.id)).files;
    expect(read.id).toBe(file.id);
    for (const f of [file, read]) {
      if (row.has) {
        // A thumbnail is its own resource: a non-empty URL that is not the original's.
        expect(typeof f.thumbnailUrl).toBe('string');
        expect(f.thumbnailUrl).not.toBe('');
        expect(f.thumbnailUrl).not.toBe(f.url);
      } else expect(f.thumbnailUrl ?? null).toBeNull();
    }
  });

  // Error fields, attachFile. A row that asserts `field` carries exactly one fault: which of several is
  // reported is unspecified. A mimeType outside the accepted list, or one the bytes do not match, names
  // mimeType; bytes of no accepted type, empty, or over 10 MB name bytes; a non-image photo names kind.
  // inferred: "the bytes do not match" means bytes of another accepted type; bytes of no accepted type
  // declared as an accepted mimeType name bytes.
  const rejected: Array<{
    name: string;
    kind: FileKind;
    bytes: () => Uint8Array;
    mimeType: string;
    field?: string;
  }> = [
    {
      name: 'unrecognised (text) bytes declared image/png',
      kind: 'photo',
      bytes: () => TEXT,
      mimeType: 'image/png',
      field: 'bytes',
    },
    {
      name: 'unrecognised (text) bytes declared application/pdf',
      kind: 'receipt',
      bytes: () => TEXT,
      mimeType: 'application/pdf',
      field: 'bytes',
    },
    {
      name: 'PNG bytes declared application/pdf',
      kind: 'receipt',
      bytes: () => PNG,
      mimeType: 'application/pdf',
      field: 'mimeType',
    },
    {
      name: 'PDF bytes declared image/jpeg',
      kind: 'other',
      bytes: () => PDF,
      mimeType: 'image/jpeg',
      field: 'mimeType',
    },
    {
      name: 'an unaccepted mimeType (text/plain) on PNG bytes',
      kind: 'other',
      bytes: () => PNG,
      mimeType: 'text/plain',
      field: 'mimeType',
    },
    {
      name: 'an unaccepted mimeType (image/gif) on PNG bytes',
      kind: 'photo',
      bytes: () => PNG,
      mimeType: 'image/gif',
      field: 'mimeType',
    },
    {
      name: 'GIF bytes declared image/png',
      kind: 'photo',
      bytes: () => GIF,
      mimeType: 'image/png',
      field: 'bytes',
    },
    {
      name: 'empty bytes',
      kind: 'other',
      bytes: () => new Uint8Array(0),
      mimeType: 'application/pdf',
      field: 'bytes',
    },
    {
      name: 'a valid PDF one byte over 10 MB',
      kind: 'receipt',
      bytes: () => pdfOfSize(MAX_FILE_BYTES + 1),
      mimeType: 'application/pdf',
      field: 'bytes',
    },
    {
      name: 'an unknown kind',
      kind: invalid<FileKind>('video'),
      bytes: () => PDF,
      mimeType: 'application/pdf',
      field: 'kind',
    },
    {
      name: 'a photo that is a PDF (matching bytes and mimeType)',
      kind: 'photo',
      bytes: () => PDF,
      mimeType: 'application/pdf',
      field: 'kind',
    },
    // Several faults each: rejected, field unspecified.
    {
      name: 'an unsupported type (text/plain) on text bytes',
      kind: 'other',
      bytes: () => TEXT,
      mimeType: 'text/plain',
    },
    {
      name: 'a photo of PDF bytes declared image/jpeg',
      kind: 'photo',
      bytes: () => PDF,
      mimeType: 'image/jpeg',
    },
    {
      name: 'GIF bytes declared image/gif',
      kind: 'photo',
      bytes: () => GIF,
      mimeType: 'image/gif',
    },
    // inferred: a thumbnail failure surfaces as INVALID_INPUT (the plan says only "an error").
    {
      name: 'a photo with a PNG header and an undecodable body',
      kind: 'photo',
      bytes: () => Uint8Array.from([...PNG.subarray(0, 16), ...TEXT]),
      mimeType: 'image/png',
    },
  ];

  test.each(rejected)(
    'R7 attachFile rejects $name: INVALID_INPUT, nothing written',
    async ({ kind, bytes, mimeType, field }) => {
      const { user, world } = await setup();
      const before = await fullState(user.userId, world.ids);
      await expectCode(
        d.attachFile(user.agent, world.items.drill.id, { kind, bytes: bytes(), mimeType }),
        'INVALID_INPUT',
        field
      );
      expect(await fullState(user.userId, world.ids)).toEqual(before);
    }
  );
});

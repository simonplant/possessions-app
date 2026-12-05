import { Session } from '../../support/client';
import {
  Agent,
  PDF_B64,
  PNG_B64,
  allHistory,
  normalize,
  seed,
  type ItemDetail,
  type ItemOut,
  type PlaceOut,
  type PlaceTreeOut,
  type Seed,
} from '../../support/mcp';

// R7: each write tool's effect, read back through the read tools; batch limits; attach_file by base64;
// caller-supplied URLs refused per R20.

let agent: Agent;
beforeAll(async () => {
  agent = await Agent.connect(await Session.newUser());
});
afterAll(async () => {
  await agent?.close();
});

const getItem = (itemId: string) => agent.ok<ItemDetail>('get_item', { itemId });
const getPlace = (placeId: string) =>
  agent.ok<{ place: PlaceOut; children: PlaceOut[]; items: ItemOut[] }>('get_place', { placeId });
const changeCount = async () => (await allHistory(agent)).length;

describe('R7 places', () => {
  test('R7 create_place: location › area › container, each readable with its path', async () => {
    const loc = await agent.ok<{ changeId: string; place: PlaceOut }>('create_place', {
      kind: 'location',
      name: 'Studio',
    });
    const area = await agent.ok<{ place: PlaceOut }>('create_place', {
      kind: 'area',
      name: 'Shelf',
      parentId: loc.place.id,
    });
    const box = await agent.ok<{ place: PlaceOut }>('create_place', {
      kind: 'container',
      name: 'Box A',
      parentId: area.place.id,
    });
    expect(typeof loc.changeId).toBe('string');
    expect((await getPlace(box.place.id)).place).toMatchObject({
      kind: 'container',
      name: 'Box A',
      parentId: area.place.id,
      path: 'Studio › Shelf › Box A',
    });
    expect((await getPlace(loc.place.id)).children.map((c) => c.id)).toEqual([area.place.id]);
  });

  test.each([
    ['area without parentId', { kind: 'area', name: 'Floating' }, 'parentId'],
    ['container without parentId', { kind: 'container', name: 'Floating' }, 'parentId'],
    ['unknown kind', { kind: 'room', name: 'Den' }, 'kind'],
    ['empty name', { kind: 'location', name: '' }, 'name'],
  ])(
    'R7 R9 create_place %s → INVALID_INPUT naming the field; nothing written',
    async (_l, args, field) => {
      const before = await changeCount();
      const e = await agent.err('create_place', args);
      expect({ code: e.code, field: e.field }).toEqual({ code: 'INVALID_INPUT', field });
      expect(await changeCount()).toBe(before);
    }
  );

  test('R7 update_place renames; the paths beneath follow', async () => {
    const s = await seed(agent, ' upd');
    const res = await agent.ok<{ changeId: string; place: PlaceOut }>('update_place', {
      placeId: s.garage.id,
      name: 'Workshop',
    });
    expect(res.place).toMatchObject({ id: s.garage.id, name: 'Workshop' });
    expect((await getPlace(s.bin3.id)).place.path).toBe(`Home upd › Workshop › Bin 3`);
    expect((await getItem(s.drill.id)).path).toBe(`Home upd › Workshop › Bin 3`);
  });

  test('R7 R5 delete_place: an empty place goes; a place with contents is CONFLICT', async () => {
    const s = await seed(agent, ' del');
    const { place } = await agent.ok<{ place: PlaceOut }>('create_place', {
      kind: 'container',
      name: 'Spare',
      parentId: s.office.id,
    });
    const res = await agent.ok<{ changeId: string }>('delete_place', { placeId: place.id });
    expect(typeof res.changeId).toBe('string');
    expect((await agent.err('get_place', { placeId: place.id })).code).toBe('NOT_FOUND');
    const { places } = await agent.ok<{ places: PlaceTreeOut }>('list_places', {});
    expect(JSON.stringify(places)).not.toContain(place.id);

    const before = normalize(await getPlace(s.garage.id));
    const e = await agent.err('delete_place', { placeId: s.garage.id });
    expect(e.code).toBe('CONFLICT');
    expect(normalize(await getPlace(s.garage.id))).toEqual(before);
  });
});

describe('R7 items', () => {
  let s: Seed;
  beforeAll(async () => {
    s = await seed(agent, ' items');
  });

  test('R7 add_items: 50 items in one change, all readable', async () => {
    const items = Array.from({ length: 50 }, (_, i) => ({
      name: `Screw ${i}`,
      placeId: s.bin3.id,
    }));
    const res = await agent.ok<{ changeId: string; items: ItemOut[] }>('add_items', { items });
    expect(res.items).toHaveLength(50);
    const changes = await allHistory(agent);
    expect(changes.filter((c) => c.changeId === res.changeId)).toHaveLength(1);
    expect(
      (await getPlace(s.bin3.id)).items.filter((i) => i.name.startsWith('Screw '))
    ).toHaveLength(50);
  });

  test.each([
    ['51 items', () => Array.from({ length: 51 }, (_, i) => ({ name: `Nail ${i}` })), 'items'],
    ['an empty list', () => [], 'items'],
    [
      'one entry with an empty name',
      () => [{ name: 'Good one' }, { name: '' }, { name: 'Another' }],
      'items.1.name',
    ],
  ])(
    'R7 R9 add_items with %s → INVALID_INPUT naming the field; nothing written',
    async (_l, items, field) => {
      const before = await changeCount();
      const e = await agent.err('add_items', { items: items() });
      expect({ code: e.code, field: e.field }).toEqual({ code: 'INVALID_INPUT', field });
      expect(await changeCount()).toBe(before);
    }
  );

  test('R7 add_items with one unknown placeId fails the whole call', async () => {
    const before = await changeCount();
    const e = await agent.err('add_items', {
      items: [
        { name: 'Orphan A', placeId: s.bin3.id },
        { name: 'Orphan B', placeId: crypto.randomUUID() },
      ],
    });
    expect(e.code).toBe('NOT_FOUND');
    expect(await changeCount()).toBe(before);
  });

  test('R7 update_item changes the given fields only', async () => {
    const res = await agent.ok<{ changeId: string; item: ItemOut }>('update_item', {
      itemId: s.lamp.id,
      description: 'Brass, green shade',
      quantity: 2,
    });
    expect(res.item).toMatchObject({
      id: s.lamp.id,
      description: 'Brass, green shade',
      quantity: 2,
    });
    expect(await getItem(s.lamp.id)).toMatchObject({
      name: s.lamp.name,
      description: 'Brass, green shade',
      quantity: 2,
      category: 'Lighting',
      placeId: s.office.id,
    });
  });

  test.each([
    ['a placeId', { placeId: crypto.randomUUID() }],
    ['a state', { state: 'SOLD' }],
  ])('R7 R9 update_item with %s → INVALID_INPUT', async (_l, extra) => {
    // inferred: location and state are not item fields here; their keys are rejected as unknown input.
    const e = await agent.err('update_item', { itemId: s.lamp.id, ...extra });
    expect(e.code).toBe('INVALID_INPUT');
  });

  // inferred: `note` reads back as stateNote, and dueDate as the same YYYY-MM-DD string.
  test('R7 set_item_state LOANED with note, counterparty and due date', async () => {
    const res = await agent.ok<{ changeId: string; item: ItemOut }>('set_item_state', {
      itemId: s.drill.id,
      state: 'LOANED',
      note: 'for the deck',
      counterparty: 'Sam',
      dueDate: '2027-03-01',
    });
    expect(res.item.state).toBe('LOANED');
    expect(await getItem(s.drill.id)).toMatchObject({
      state: 'LOANED',
      stateNote: 'for the deck',
      counterparty: 'Sam',
      dueDate: '2027-03-01',
    });
    const back = await agent.ok<{ item: ItemOut }>('set_item_state', {
      itemId: s.drill.id,
      state: 'ACTIVE',
    });
    expect(back.item.state).toBe('ACTIVE');
  });

  test('R7 R5 delete_item: gone from every read', async () => {
    const { items } = await agent.ok<{ items: ItemOut[] }>('add_items', {
      items: [{ name: 'Broken mug', placeId: s.office.id }],
    });
    const res = await agent.ok<{ changeId: string }>('delete_item', { itemId: items[0].id });
    expect(typeof res.changeId).toBe('string');
    expect((await agent.err('get_item', { itemId: items[0].id })).code).toBe('NOT_FOUND');
    expect((await getPlace(s.office.id)).items.map((i) => i.id)).not.toContain(items[0].id);
    const found = await agent.ok<{ items: ItemOut[] }>('search_items', { query: 'Broken mug' });
    expect(found.items.map((i) => i.id)).not.toContain(items[0].id);
  });
});

describe('R7 move_items', () => {
  test('R7 move_items: 100 items in one change', async () => {
    const s = await seed(agent, ' move');
    const ids: string[] = [];
    for (let batch = 0; batch < 2; batch++) {
      const { items } = await agent.ok<{ items: ItemOut[] }>('add_items', {
        items: Array.from({ length: 50 }, (_, i) => ({
          name: `Washer ${batch}-${i}`,
          placeId: s.bin3.id,
        })),
      });
      ids.push(...items.map((i) => i.id));
    }
    const res = await agent.ok<{ changeId: string; items: ItemOut[] }>('move_items', {
      itemIds: ids,
      toPlaceId: s.cabin.id,
    });
    expect(res.items).toHaveLength(100);
    expect(res.items.every((i) => i.placeId === s.cabin.id && i.path === 'Cabin move')).toBe(true);
    expect((await getPlace(s.cabin.id)).items).toHaveLength(100);

    const before = await changeCount();
    const e = await agent.err('move_items', {
      itemIds: [...ids, s.drill.id],
      toPlaceId: s.office.id,
    });
    expect({ code: e.code, field: e.field }).toEqual({ code: 'INVALID_INPUT', field: 'itemIds' });
    expect(await changeCount()).toBe(before);
  });

  test('R7 move_items with one unknown ID fails the whole call; nothing moves', async () => {
    const s = await seed(agent, ' move2');
    const before = await changeCount();
    const e = await agent.err('move_items', {
      itemIds: [s.drill.id, crypto.randomUUID()],
      toPlaceId: s.office.id,
    });
    expect(e.code).toBe('NOT_FOUND');
    expect((await getItem(s.drill.id)).placeId).toBe(s.bin3.id);
    expect(await changeCount()).toBe(before);
  });
});

describe('R7 attach_file', () => {
  let s: Seed;
  /** Receives only refused attachments: it must end with no files. */
  let target: string;
  const expectNoFiles = async () => {
    const item = await getItem(target);
    expect([...item.photos, ...item.documents]).toEqual([]);
  };
  beforeAll(async () => {
    s = await seed(agent, ' attach');
    const { items } = await agent.ok<{ items: ItemOut[] }>('add_items', {
      items: [{ name: 'Bare shelf' }],
    });
    target = items[0].id;
  });

  test('R7 a base64 PNG photo is stored with a thumbnail and listed under photos', async () => {
    const res = await agent.ok<{
      changeId: string;
      file: { id: string; thumbnailUrl?: string | null };
    }>('attach_file', {
      itemId: s.drill.id,
      kind: 'photo',
      base64: PNG_B64,
      mimeType: 'image/png',
    });
    expect(typeof res.changeId).toBe('string');
    expect(typeof res.file.thumbnailUrl).toBe('string');
    const item = await getItem(s.drill.id);
    expect(item.photos.map((p) => p.id)).toEqual([res.file.id]);
    expect(item.documents).toEqual([]);
  });

  test('R7 a base64 PDF receipt is listed under documents', async () => {
    const res = await agent.ok<{ file: { id: string } }>('attach_file', {
      itemId: s.lamp.id,
      kind: 'receipt',
      base64: PDF_B64,
      mimeType: 'application/pdf',
    });
    const item = await getItem(s.lamp.id);
    expect(item.documents.map((d) => d.id)).toEqual([res.file.id]);
    expect(item.photos).toEqual([]);
  });

  test.each([
    ['bytes that do not match mimeType', { kind: 'photo', base64: PDF_B64, mimeType: 'image/png' }],
    ['a PDF as a photo', { kind: 'photo', base64: PDF_B64, mimeType: 'application/pdf' }],
    ['neither url nor base64', { kind: 'photo' }],
    ['an unknown kind', { kind: 'selfie', base64: PNG_B64, mimeType: 'image/png' }],
  ])('R7 R9 attach_file with %s → INVALID_INPUT; nothing attached', async (_l, args) => {
    const e = await agent.err('attach_file', { itemId: target, ...args });
    expect(e.code).toBe('INVALID_INPUT');
    await expectNoFiles();
  });

  test('R7 R9 a file over 10 MB → INVALID_INPUT; nothing attached', async () => {
    // inferred: the domain's size limit surfaces as INVALID_INPUT.
    const big = Buffer.alloc(10 * 1024 * 1024 + 1);
    Buffer.from(PDF_B64, 'base64').copy(big);
    const e = await agent.err('attach_file', {
      itemId: target,
      kind: 'manual',
      base64: big.toString('base64'),
      mimeType: 'application/pdf',
    });
    expect(e.code).toBe('INVALID_INPUT');
    await expectNoFiles();
  });

  // R20 through MCP: no fetch leaves for a refused URL; the refusal is INVALID_INPUT.
  test.each([
    'https://127.0.0.1/photo.png',
    'https://localhost/photo.png',
    'https://10.0.0.8/photo.png',
    'https://169.254.169.254/latest/meta-data',
    'https://[::1]/photo.png',
    'http://example.com/photo.png',
    'ftp://example.com/photo.png',
  ])('R7 R20 attach_file url %s → INVALID_INPUT; nothing attached', async (url) => {
    const e = await agent.err('attach_file', { itemId: target, kind: 'photo', url });
    expect({ url, code: e.code }).toEqual({ url, code: 'INVALID_INPUT' });
    await expectNoFiles();
  });
});

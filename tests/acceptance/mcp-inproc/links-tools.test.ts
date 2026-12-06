import { startFakeAnthropic, type FakeAnthropic } from '../../support/fake-anthropic';
import { InprocAgent } from '../../support/inproc-mcp';
import { bootOAuth } from '../../support/oauth-inproc';
import {
  expireCaptureLink,
  expireViewLink,
  jpeg,
  newestCaptureLink,
  newestViewLink,
  png,
  tokenOf,
  viewLinkRows,
  captureLinkRows,
  captureRows,
  type CaptureLinkOut,
  type CapturesPage,
  type Photo,
  type ViewLinkOut,
} from '../../support/links';
import { accepted, uploadInproc } from '../../support/links-inproc';
import { allHistory, seed, type ItemDetail, type ItemOut, type PlaceOut, type Seed } from '../../support/mcp';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// plan-w6.md, MCP tools, in process (decision logic for mutation): get_view_link and create_capture_link
// inputs, scoping and stored rows; prune of expired links of the same kind; list_captures filters;
// add_items `captureIds` rules (1–10, CONFLICT, NOT_FOUND, INVALID_INPUT, all-or-nothing, undo);
// analyze_photo `captureId`. Captures are made through the real capture route in process.

const APP = 'https://inventory.inproc.example';
let fake: FakeAnthropic;
let alice: InprocAgent;
let bob: InprocAgent;
let s: Seed;
let sb: Seed;
let PNG: Uint8Array;
let JPEG: Uint8Array;

beforeAll(async () => {
  fake = await startFakeAnthropic();
  await bootOAuth({ ANTHROPIC_API_KEY: 'fake-key', ANTHROPIC_BASE_URL: fake.url });
  alice = await InprocAgent.connect();
  bob = await InprocAgent.connect();
  s = await seed(alice, ' lt');
  sb = await seed(bob, ' lt-b');
  PNG = await png();
  JPEG = await jpeg();
});
afterAll(async () => {
  await alice?.close();
  await bob?.close();
  await fake?.close();
});

const pngPhoto = (name = 'p.png'): Photo => ({ bytes: PNG, type: 'image/png', name });
const jpegPhoto = (name = 'j.jpg'): Photo => ({ bytes: JPEG, type: 'image/jpeg', name });

const box = async (agent: InprocAgent, name: string, parentId: string) =>
  (await agent.ok<{ place: PlaceOut }>('create_place', { kind: 'container', name, parentId })).place;

/** Captures on a fresh container of `agent`'s user, in upload order. */
async function captures(agent: InprocAgent, parentId: string, photos: Photo[]) {
  const place = await box(agent, `Box ${crypto.randomUUID().slice(0, 6)}`, parentId);
  const l = await agent.ok<CaptureLinkOut>('create_capture_link', { placeId: place.id });
  const up = await uploadInproc(tokenOf(l.url), photos);
  if (!accepted(up.status)) throw new Error(`upload ${up.status}: ${up.text}`);
  const listed = await agent.ok<CapturesPage>('list_captures', { placeId: place.id });
  return { place, ids: listed.captures.map((c) => c.id), listed: listed.captures };
}
const listIds = async (agent: InprocAgent, placeId: string) =>
  (await agent.ok<CapturesPage>('list_captures', { placeId })).captures.map((c) => c.id);
const historyIds = async (agent: InprocAgent) => (await allHistory(agent)).map((c) => c.changeId);

describe('R16 get_view_link inputs', () => {
  const OK: Array<[string, () => Record<string, unknown>, { view: string; target: () => string | null; query: string | null }]> = [
    ['place', () => ({ view: 'place', id: s.garage.id }), { view: 'place', target: () => s.garage.id, query: null }],
    ['item', () => ({ view: 'item', id: s.lamp.id }), { view: 'item', target: () => s.lamp.id, query: null }],
    ['search', () => ({ view: 'search', query: 'Lamp' }), { view: 'search', target: () => null, query: 'Lamp' }],
    ['activity', () => ({ view: 'activity' }), { view: 'activity', target: () => null, query: null }],
  ];
  test.each(OK)('R16 %s → URL under <APP_URL>/v/; one row with view, target, query, principal, client', async (_l, args, want) => {
    const out = await alice.ok<ViewLinkOut>('get_view_link', args());
    const row = await newestViewLink(alice.userId);
    expect({
      view: out.view,
      url: out.url.startsWith(`${APP}/v/vl_`),
      row: { view: row.view, target: row.target_id, query: row.query, principal: row.principal_id, client: row.client_name, revoked: row.revoked_at },
    }).toEqual({
      view: want.view,
      url: true,
      row: { view: want.view, target: want.target(), query: want.query, principal: `key:${alice.key.id}`, client: alice.key.name, revoked: null },
    });
  });

  // inferred: a non-uuid id, an empty query and an unknown key are INVALID_INPUT; an id of the other kind
  // (an item id for a place view, a place id for an item view) is NOT_FOUND.
  const ERR: Array<[string, () => Promise<Record<string, unknown>>, string]> = [
    ['no view', async () => ({}), 'INVALID_INPUT'],
    ['an unknown view', async () => ({ view: 'settings' }), 'INVALID_INPUT'],
    ['place without id', async () => ({ view: 'place' }), 'INVALID_INPUT'],
    ['item without id', async () => ({ view: 'item' }), 'INVALID_INPUT'],
    ['search without query', async () => ({ view: 'search' }), 'INVALID_INPUT'],
    ['search with an empty query', async () => ({ view: 'search', query: '' }), 'INVALID_INPUT'],
    ['place with a non-uuid id', async () => ({ view: 'place', id: 'garage' }), 'INVALID_INPUT'],
    ['an unknown key', async () => ({ view: 'activity', color: 'red' }), 'INVALID_INPUT'],
    ['place with an item id', async () => ({ view: 'place', id: s.drill.id }), 'NOT_FOUND'],
    ['item with a place id', async () => ({ view: 'item', id: s.bin3.id }), 'NOT_FOUND'],
    ["another user's place", async () => ({ view: 'place', id: sb.home.id }), 'NOT_FOUND'],
    ["another user's item", async () => ({ view: 'item', id: sb.drill.id }), 'NOT_FOUND'],
    [
      'a deleted place',
      async () => {
        const p = await box(alice, 'Gone box lt', s.office.id);
        await alice.ok('delete_place', { placeId: p.id });
        return { view: 'place', id: p.id };
      },
      'NOT_FOUND',
    ],
  ];
  test.each(ERR)('R16 R2 R9 %s → the row’s code; no row', async (label, args, code) => {
    const input = await args();
    const before = (await viewLinkRows(alice.userId)).length;
    const e = await alice.err('get_view_link', input);
    expect({ label, code: e.code, rows: (await viewLinkRows(alice.userId)).length }).toEqual({ label, code, rows: before });
  });
});

describe('R17 create_capture_link inputs', () => {
  const OK: Array<[string, () => Record<string, unknown>, () => { kind: string; id: string }]> = [
    ['an item', () => ({ itemId: s.drill.id }), () => ({ kind: 'item', id: s.drill.id })],
    ['a location', () => ({ placeId: s.home.id }), () => ({ kind: 'place', id: s.home.id })],
    ['an area', () => ({ placeId: s.garage.id }), () => ({ kind: 'place', id: s.garage.id })],
    ['a container', () => ({ placeId: s.bin3.id }), () => ({ kind: 'place', id: s.bin3.id })],
  ];
  test.each(OK)('R17 %s → URL under <APP_URL>/capture/; the target; one row', async (_l, args, want) => {
    const out = await alice.ok<CaptureLinkOut>('create_capture_link', args());
    const row = await newestCaptureLink(alice.userId);
    expect({
      url: out.url.startsWith(`${APP}/capture/cl_`),
      target: { kind: out.target.kind, id: out.target.id },
      row: { kind: row.target_kind, id: row.target_id, principal: row.principal_id, client: row.client_name },
    }).toEqual({
      url: true,
      target: want(),
      row: { kind: want().kind, id: want().id, principal: `key:${alice.key.id}`, client: alice.key.name },
    });
  });

  const ERR: Array<[string, () => Record<string, unknown>, string]> = [
    ['neither', () => ({}), 'INVALID_INPUT'],
    ['both', () => ({ itemId: s.drill.id, placeId: s.bin3.id }), 'INVALID_INPUT'],
    ['a non-uuid itemId', () => ({ itemId: 'drill' }), 'INVALID_INPUT'],
    ['an item id as placeId', () => ({ placeId: s.drill.id }), 'NOT_FOUND'],
    ['a place id as itemId', () => ({ itemId: s.bin3.id }), 'NOT_FOUND'],
    ["another user's item", () => ({ itemId: sb.drill.id }), 'NOT_FOUND'],
    ["another user's place", () => ({ placeId: sb.bin3.id }), 'NOT_FOUND'],
  ];
  test.each(ERR)('R17 R2 R9 %s → the row’s code; no row', async (label, args, code) => {
    const before = (await captureLinkRows(alice.userId)).length;
    const e = await alice.err('create_capture_link', args());
    expect({ label, code: e.code, rows: (await captureLinkRows(alice.userId)).length }).toEqual({ label, code, rows: before });
  });

  test('R17 R2a a read key → FORBIDDEN', async () => {
    const reader = await InprocAgent.connect({ userId: alice.userId, scope: 'read' });
    const e = await reader.err('create_capture_link', { itemId: s.drill.id });
    await reader.close();
    expect(e.code).toBe('FORBIDDEN');
  });
});

describe('R16 R17 expired links are pruned when a link of the same kind is created', () => {
  test('R16 R17 an expired view link goes with the next view link, not with a capture link; and the reverse', async () => {
    const agent = await InprocAgent.connect();
    const w = await seed(agent, ' prune');
    await agent.ok('get_view_link', { view: 'activity' });
    const view = await newestViewLink(agent.userId);
    await agent.ok('create_capture_link', { itemId: w.drill.id });
    const capture = await newestCaptureLink(agent.userId);
    await expireViewLink(view.id);
    await expireCaptureLink(capture.id);
    const ids = async () => ({
      views: (await viewLinkRows(agent.userId)).map((r) => r.id),
      captures: (await captureLinkRows(agent.userId)).map((r) => r.id),
    });

    await agent.ok('create_capture_link', { itemId: w.lamp.id });
    const afterCapture = await ids();
    await agent.ok('get_view_link', { view: 'activity' });
    const afterView = await ids();
    await agent.close();
    expect({
      viewKeptByCapture: afterCapture.views.includes(view.id),
      captureGoneByCapture: afterCapture.captures.includes(capture.id),
      viewGoneByView: afterView.views.includes(view.id),
      liveCaptures: afterView.captures.length,
      liveViews: afterView.views.length,
    }).toEqual({ viewKeptByCapture: true, captureGoneByCapture: false, viewGoneByView: false, liveCaptures: 1, liveViews: 1 });
  });
});

describe('R17 list_captures filters', () => {
  test('R17 exactly the six fields; oldest first; only that place; processed and undone captures leave', async () => {
    const one = await captures(alice, s.garage.id, [pngPhoto('a.png'), jpegPhoto('b.jpg'), pngPhoto('c.png')]);
    const other = await captures(alice, s.garage.id, [pngPhoto('elsewhere.png')]);
    expect({
      keys: one.listed.map((c) => Object.keys(c).sort()),
      names: one.listed.map((c) => c.filename),
      places: [...new Set(one.listed.map((c) => c.placeId))],
      otherAbsent: one.ids.some((id) => other.ids.includes(id)),
    }).toEqual({
      keys: Array(3).fill(['createdAt', 'filename', 'id', 'mimeType', 'placeId', 'size']),
      names: ['a.png', 'b.jpg', 'c.png'],
      places: [one.place.id],
      otherAbsent: false,
    });

    await alice.ok('add_items', { items: [{ name: 'From b lt', captureIds: [one.ids[1]] }] });
    expect(await listIds(alice, one.place.id)).toEqual([one.ids[0], one.ids[2]]);
  });

  test('R17 since: at or after the instant; a future instant → none', async () => {
    const { place, listed } = await captures(alice, s.garage.id, [pngPhoto('x.png')]);
    // inferred: `since` keeps captures created at or after the instant.
    const at = await alice.ok<CapturesPage>('list_captures', { placeId: place.id, since: listed[0].createdAt });
    const future = await alice.ok<CapturesPage>('list_captures', {
      placeId: place.id,
      since: new Date(Date.parse(listed[0].createdAt) + 60_000).toISOString(),
    });
    const past = await alice.ok<CapturesPage>('list_captures', {
      placeId: place.id,
      since: new Date(Date.parse(listed[0].createdAt) - 60_000).toISOString(),
    });
    expect({ at: at.captures.length, future: future.captures.length, past: past.captures.length }).toEqual({ at: 1, future: 0, past: 1 });
  });

  test('R17 an undone place upload leaves the list', async () => {
    const place = await box(alice, 'Undo lt', s.garage.id);
    const l = await alice.ok<CaptureLinkOut>('create_capture_link', { placeId: place.id });
    const up = await uploadInproc(tokenOf(l.url), [pngPhoto()]);
    const changeId = (up.body.data as { changeId: string }).changeId;
    const before = (await listIds(alice, place.id)).length;
    await alice.ok('undo_change', { changeId });
    expect({ before, after: (await listIds(alice, place.id)).length }).toEqual({ before: 1, after: 0 });
  });

  // inferred: field names in errors follow the input keys.
  // Every row has all four columns: Jest hands a short row's missing argument a `done` callback.
  const ERR: Array<[string, () => Record<string, unknown>, string, string | null]> = [
    ['no placeId', () => ({}), 'INVALID_INPUT', 'placeId'],
    ['since not an instant', () => ({ placeId: s.bin3.id, since: 'yesterday' }), 'INVALID_INPUT', 'since'],
    ['a junk cursor', () => ({ placeId: s.bin3.id, cursor: 'junk' }), 'INVALID_INPUT', 'cursor'],
    ['an unknown key', () => ({ placeId: s.bin3.id, color: 'red' }), 'INVALID_INPUT', 'color'],
    ['an item id as placeId', () => ({ placeId: s.drill.id }), 'NOT_FOUND', null],
    ["another user's place", () => ({ placeId: sb.bin3.id }), 'NOT_FOUND', null],
  ];
  test.each(ERR)('R17 R2 R9 %s → the row’s code and field', async (label, args, code, field) => {
    const control = await alice.ok<CapturesPage>('list_captures', { placeId: s.bin3.id });
    const e = await alice.err('list_captures', args());
    expect({ label, control: Array.isArray(control.captures), code: e.code, ...(field ? { field: e.field } : {}) }).toEqual({
      label,
      control: true,
      code,
      ...(field ? { field } : {}),
    });
  });
});

describe('R17 add_items captureIds rules', () => {
  test('R17 10 captures (the maximum) → 10 photos; the captures record the item', async () => {
    const { place, ids } = await captures(alice, s.garage.id, Array.from({ length: 10 }, (_, i) => pngPhoto(`m${i}.png`)));
    const { items } = await alice.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Ten lt', placeId: place.id, captureIds: ids }] });
    const rows = (await captureRows(alice.userId)).filter((r) => ids.includes(r.id));
    expect({
      photos: (await alice.ok<ItemDetail>('get_item', { itemId: items[0].id })).photos.length,
      processed: rows.every((r) => r.processed_at !== null && r.item_id === items[0].id),
      listed: await listIds(alice, place.id),
    }).toEqual({ photos: 10, processed: true, listed: [] });
  });

  test('R17 two entries, each with its own captures, beside one without → each item gets its own photos', async () => {
    const { ids } = await captures(alice, s.garage.id, [pngPhoto('k1.png'), jpegPhoto('k2.jpg'), pngPhoto('k3.png')]);
    const { items } = await alice.ok<{ items: ItemOut[] }>('add_items', {
      items: [
        { name: 'Kettle lt', captureIds: [ids[0], ids[1]] },
        { name: 'Plain lt' },
        { name: 'Toaster lt', captureIds: [ids[2]] },
      ],
    });
    const count = async (id: string) => (await alice.ok<ItemDetail>('get_item', { itemId: id })).photos.length;
    expect(await Promise.all(items.map((i) => count(i.id)))).toEqual([2, 0, 1]);
  });

  type Bad = { args: (ids: string[], used: string, theirs: string) => Record<string, unknown>; code: string; field?: string };
  // inferred: count and shape errors name `captureIds`; duplicates are INVALID_INPUT wherever they sit.
  const BAD: Array<[string, Bad]> = [
    ['an empty captureIds', { args: () => ({ items: [{ name: 'E', captureIds: [] }] }), code: 'INVALID_INPUT', field: 'captureIds' }],
    [
      '11 captureIds',
      { args: (ids) => ({ items: [{ name: 'E', captureIds: [...ids, ...Array.from({ length: 10 }, () => crypto.randomUUID())] }] }), code: 'INVALID_INPUT', field: 'captureIds' },
    ],
    ['a non-uuid capture id', { args: () => ({ items: [{ name: 'E', captureIds: ['abc'] }] }), code: 'INVALID_INPUT' }],
    ['a duplicate within an entry', { args: (ids) => ({ items: [{ name: 'E', captureIds: [ids[0], ids[0]] }] }), code: 'INVALID_INPUT' }],
    [
      'a duplicate across entries',
      { args: (ids) => ({ items: [{ name: 'E1', captureIds: [ids[0]] }, { name: 'E2', captureIds: [ids[0]] }] }), code: 'INVALID_INPUT' },
    ],
    ['an unknown capture', { args: (ids) => ({ items: [{ name: 'E', captureIds: [ids[0], crypto.randomUUID()] }] }), code: 'NOT_FOUND' }],
    ["another user's capture", { args: (ids, _u, theirs) => ({ items: [{ name: 'E', captureIds: [ids[0], theirs] }] }), code: 'NOT_FOUND' }],
    ['a processed capture', { args: (ids, used) => ({ items: [{ name: 'E', captureIds: [ids[0], used] }] }), code: 'CONFLICT', field: 'captureIds' }],
    [
      'a good entry beside a processed capture',
      { args: (ids, used) => ({ items: [{ name: 'Good', captureIds: [ids[0]] }, { name: 'Bad', captureIds: [used] }] }), code: 'CONFLICT', field: 'captureIds' },
    ],
  ];
  test.each(BAD)('R17 R9 %s → the row’s code; nothing written, captures unchanged', async (label, bad) => {
    const fresh = await captures(alice, s.garage.id, [pngPhoto('f.png')]);
    const usedSet = await captures(alice, s.garage.id, [pngPhoto('u.png')]);
    await alice.ok('add_items', { items: [{ name: 'User of u', captureIds: usedSet.ids }] });
    const theirs = await captures(bob, sb.garage.id, [pngPhoto('t.png')]);
    const before = { changes: await historyIds(alice), listed: await listIds(alice, fresh.place.id) };

    const e = await alice.err('add_items', bad.args(fresh.ids, usedSet.ids[0], theirs.ids[0]));
    expect({
      label,
      code: e.code,
      ...(bad.field ? { named: e.field === bad.field || e.message.includes(bad.field) } : {}),
      changes: await historyIds(alice),
      listed: await listIds(alice, fresh.place.id),
    }).toEqual({ label, code: bad.code, ...(bad.field ? { named: true } : {}), ...before });
  });

  test('R4 R17 undo restores the captures, removes the photos, and the captures can be used again', async () => {
    const { place, ids } = await captures(alice, s.garage.id, [pngPhoto('r1.png'), jpegPhoto('r2.jpg')]);
    const first = await alice.ok<{ changeId: string; items: ItemOut[] }>('add_items', { items: [{ name: 'Undo me lt', captureIds: ids }] });
    await alice.ok('undo_change', { changeId: first.changeId });
    const rows = (await captureRows(alice.userId)).filter((r) => ids.includes(r.id));
    const restored = {
      listed: (await listIds(alice, place.id)).sort(),
      rows: rows.map((r) => ({ processed: r.processed_at, item: r.item_id })),
      item: (await alice.err('get_item', { itemId: first.items[0].id })).code,
    };
    const again = await alice.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Again lt', captureIds: ids }] });
    expect({ restored, againPhotos: (await alice.ok<ItemDetail>('get_item', { itemId: again.items[0].id })).photos.length }).toEqual({
      restored: { listed: [...ids].sort(), rows: [{ processed: null, item: null }, { processed: null, item: null }], item: 'NOT_FOUND' },
      againPhotos: 2,
    });
  });
});

describe('R17 analyze_photo captureId', () => {
  type Sent = { messages: Array<{ content: Array<{ type: string; source?: { data?: string } }> }> };
  const reset = () => fetch(`${fake.url}/__fake/reset`, { method: 'POST' });
  const queue = () =>
    fetch(`${fake.url}/__fake/replies`, {
      method: 'POST',
      body: JSON.stringify({ text: JSON.stringify([{ name: 'Mug', confidence: 0.5 }]) }),
    });
  const sent = async () => (await (await fetch(`${fake.url}/__fake/requests`)).json()) as Sent[];
  const imageOf = (r: Sent | undefined) => r?.messages[0]?.content.find((c) => c.type === 'image')?.source?.data;

  test('R17 R8 unprocessed and processed captures send their own bytes; nothing written', async () => {
    const { ids } = await captures(alice, s.garage.id, [pngPhoto('red.png'), jpegPhoto('blue.jpg')]);
    const seen: Array<string | undefined> = [];
    const changes = await historyIds(alice);
    for (const id of [ids[1], ids[0]]) {
      await reset();
      await queue();
      await alice.ok('analyze_photo', { captureId: id });
      seen.push(imageOf((await sent())[0]));
    }
    const unchanged = (await historyIds(alice)).join() === changes.join();
    await alice.ok('add_items', { items: [{ name: 'Red lt', captureIds: [ids[0]] }] });
    await reset();
    await queue();
    await alice.ok('analyze_photo', { captureId: ids[0] });
    seen.push(imageOf((await sent())[0]));
    expect({ seen, unchanged }).toEqual({
      seen: [Buffer.from(JPEG).toString('base64'), Buffer.from(PNG).toString('base64'), Buffer.from(PNG).toString('base64')],
      unchanged: true,
    });
  });

  test('R17 R2 a foreign, unknown or undone capture → NOT_FOUND, no vision call', async () => {
    const theirs = await captures(bob, sb.garage.id, [pngPhoto()]);
    const place = await box(alice, 'Undone lt', s.garage.id);
    const l = await alice.ok<CaptureLinkOut>('create_capture_link', { placeId: place.id });
    const up = await uploadInproc(tokenOf(l.url), [pngPhoto()]);
    const [undone] = await listIds(alice, place.id);
    await alice.ok('undo_change', { changeId: (up.body.data as { changeId: string }).changeId });
    await reset();
    const codes = [
      (await alice.err('analyze_photo', { captureId: theirs.ids[0] })).code,
      (await alice.err('analyze_photo', { captureId: crypto.randomUUID() })).code,
      (await alice.err('analyze_photo', { captureId: undone })).code,
    ];
    expect({ codes, calls: (await sent()).length }).toEqual({ codes: ['NOT_FOUND', 'NOT_FOUND', 'NOT_FOUND'], calls: 0 });
  });
});

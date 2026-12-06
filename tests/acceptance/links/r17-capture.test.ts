import { Session, fakeAnthropic } from '../../support/client';
import {
  Agent,
  allHistory,
  appUrl,
  seed,
  type ChangeOut,
  type FileOut,
  type ItemDetail,
  type ItemOut,
  type PlaceOut,
  type Seed,
} from '../../support/mcp';
import {
  CAPTURE_TOKEN,
  CAPTURE_TTL_DEFAULT,
  GIF,
  MAX_PHOTO_BYTES,
  TEXT,
  captureLinkRows,
  expireCaptureLink,
  expiresAfter,
  jpeg,
  newestCaptureLink,
  photoForm,
  png,
  pngOfSize,
  tokenOf,
  unknownToken,
  webp,
  type CaptureLinkOut,
  type CaptureOut,
  type CapturesPage,
  type Photo,
  type UploadOut,
  type ViewLinkOut,
} from '../../support/links';
import { FOREIGN_ORIGINS, appOrigin, escapeHtml, hasPath, page, pathOf, rowOf, userIdOf } from '../../support/web';

// R17 (plan-w6.md, Tests: R17 link, upload item, upload place, add_items, analyze, expiry; R13 Capture
// screen): create_capture_link → `<APP_URL>/capture/<cl_ token>` expiring after CAPTURE_LINK_TTL_SECONDS
// (3 600 by default; the e2e server sets none). `POST /api/capture/<token>` takes multipart `photo` fields
// (≤ 10 MB, jpeg/png/webp/heic by magic bytes): an item target gets photos, a place target gets captures;
// one change per request, actor user / `link:<id>` / "Capture link"; `{ data: { uploaded, changeId } }`.
// list_captures: unprocessed captures of one place, oldest first; add_items `captureIds` turn them into
// photos; analyze_photo `captureId` sends the capture's bytes to the (fake) Claude API.
// Uploads come from never-signed-in sessions sending the app's Origin, as the Capture screen does.

let owner: Session;
let ownerId: string;
let a: Agent;
let b: Agent;
let s: Seed;
let sb: Seed;
let PNG: Uint8Array;
let JPEG: Uint8Array;
let WEBP: Uint8Array;

beforeAll(async () => {
  owner = await Session.newUser();
  ownerId = (await userIdOf(owner.email)) as string;
  a = await Agent.connect(owner);
  b = await Agent.connect(await Session.newUser());
  s = await seed(a, ' r17');
  sb = await seed(b, ' r17b');
  PNG = await png();
  JPEG = await jpeg();
  WEBP = await webp();
}, 60_000);
afterAll(async () => {
  await a?.close();
  await b?.close();
});

const pngPhoto = (name = 'shelf.png'): Photo => ({ bytes: PNG, type: 'image/png', name });
const jpegPhoto = (name = 'box.jpg'): Photo => ({ bytes: JPEG, type: 'image/jpeg', name });

type Link = CaptureLinkOut & { token: string; t0: number };
async function captureLink(agent: Agent, args: Record<string, unknown>): Promise<Link> {
  const t0 = Date.now();
  const out = await agent.ok<CaptureLinkOut>('create_capture_link', args);
  return { ...out, token: tokenOf(out.url), t0 };
}

async function upload(token: string, photos: Photo[], origin: string | null = appOrigin(), extra: Record<string, string> = {}) {
  const res = await new Session().fetch(`/api/capture/${token}`, {
    method: 'POST',
    headers: origin === null ? {} : { origin },
    body: photoForm(photos, extra),
  });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    body = { unparsed: text };
  }
  return { status: res.status, body };
}
// inferred: a successful upload answers 200 or 201.
const accepted = (status: number) => status === 200 || status === 201;

async function okUpload(token: string, photos: Photo[]) {
  const r = await upload(token, photos);
  if (!accepted(r.status)) throw new Error(`upload ${r.status}: ${JSON.stringify(r.body)}`);
  return (r.body as UploadOut).data;
}

async function listAll(agent: Agent, placeId: string, extra: Record<string, unknown> = {}): Promise<CaptureOut[]> {
  const out: CaptureOut[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 50; i++) {
    const r = await agent.ok<CapturesPage>('list_captures', { placeId, ...extra, ...(cursor ? { cursor } : {}) });
    out.push(...r.captures);
    cursor = r.nextCursor ?? undefined;
    if (!cursor) return out;
  }
  throw new Error('list_captures paged more than 50 times');
}

const photosOf = async (agent: Agent, itemId: string) =>
  (await agent.ok<ItemDetail>('get_item', { itemId })).photos;
const bytesOf = async (f: FileOut) => new Uint8Array(await (await owner.fetch(pathOf(f.url))).arrayBuffer());
const same = (x: Uint8Array, y: Uint8Array) => Buffer.from(x).equals(Buffer.from(y));
const historyIds = async () => (await allHistory(a)).map((c) => c.changeId);

const freshContainer = async (name: string) =>
  (await a.ok<{ place: PlaceOut }>('create_place', { kind: 'container', name, parentId: s.garage.id })).place;

describe('R17 create_capture_link', () => {
  test('R17 an item → <APP_URL>/capture/<cl_ token>, target { kind item, id, name, path }, expiresAt = now + 3 600 s', async () => {
    const l = await captureLink(a, { itemId: s.drill.id });
    const drill = await a.ok<ItemOut>('get_item', { itemId: s.drill.id });
    expect({
      prefix: l.url.startsWith(`${appUrl()}/capture/`),
      path: new URL(l.url).pathname === `/capture/${l.token}`,
      token: CAPTURE_TOKEN.test(l.token),
      target: l.target,
      expires: expiresAfter(l.expiresAt, l.t0, CAPTURE_TTL_DEFAULT),
    }).toEqual({
      prefix: true,
      path: true,
      token: true,
      target: { kind: 'item', id: s.drill.id, name: 'Drill r17', path: drill.path },
      expires: true,
    });
  });

  test.each([
    ['a container', () => s.bin3],
    ['an area', () => s.garage],
    ['a location', () => s.home],
  ])('R17 %s → target { kind place, id, name, path }', async (_label, place) => {
    const p = place();
    const l = await captureLink(a, { placeId: p.id });
    const read = await a.ok<{ place: PlaceOut }>('get_place', { placeId: p.id });
    expect({ token: CAPTURE_TOKEN.test(l.token), target: l.target }).toEqual({
      token: true,
      target: { kind: 'place', id: p.id, name: p.name, path: read.place.path },
    });
  });

  test('R17 R2a a read key → FORBIDDEN naming inventory:write; no link row', async () => {
    const reader = await Agent.connect(owner, { scope: 'read' });
    const before = (await captureLinkRows(ownerId)).length;
    const e = await reader.err('create_capture_link', { itemId: s.drill.id });
    await reader.close();
    expect({ code: e.code, named: e.message.includes('inventory:write'), rows: (await captureLinkRows(ownerId)).length }).toEqual({
      code: 'FORBIDDEN',
      named: true,
      rows: before,
    });
  });

  const ERRORS: Array<[string, () => Promise<Record<string, unknown>>, string]> = [
    ['both itemId and placeId', async () => ({ itemId: s.drill.id, placeId: s.bin3.id }), 'INVALID_INPUT'],
    ['neither', async () => ({}), 'INVALID_INPUT'],
    ["another user's item", async () => ({ itemId: sb.drill.id }), 'NOT_FOUND'],
    ["another user's place", async () => ({ placeId: sb.bin3.id }), 'NOT_FOUND'],
    ['an unknown item', async () => ({ itemId: crypto.randomUUID() }), 'NOT_FOUND'],
    [
      'a deleted item',
      async () => {
        const { items } = await a.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Deleted r17' }] });
        await a.ok('delete_item', { itemId: items[0].id });
        return { itemId: items[0].id };
      },
      'NOT_FOUND',
    ],
    [
      'a deleted place',
      async () => {
        const p = await freshContainer('Deleted box r17');
        await a.ok('delete_place', { placeId: p.id });
        return { placeId: p.id };
      },
      'NOT_FOUND',
    ],
  ];
  test.each(ERRORS)('R17 R2 R9 %s → the row’s code; no link row', async (label, args, code) => {
    const input = await args();
    const before = (await captureLinkRows(ownerId)).length;
    const e = await a.err('create_capture_link', input);
    expect({ label, code: e.code, rows: (await captureLinkRows(ownerId)).length }).toEqual({ label, code, rows: before });
  });
});

describe('R17 upload to an item link', () => {
  test('R17 R3 R4 two photos → two more photos with those bytes; one user change by "Capture link"; undo removes them', async () => {
    const l = await captureLink(a, { itemId: s.drill.id });
    const linkId = (await newestCaptureLink(ownerId)).id;
    const before = (await photosOf(a, s.drill.id)).map((f) => f.id);
    const changesBefore = await historyIds();

    const data = await okUpload(l.token, [pngPhoto(), jpegPhoto()]);
    const after = await photosOf(a, s.drill.id);
    const added = after.filter((f) => !before.includes(f.id));
    const addedBytes = await Promise.all(added.map(bytesOf));
    const newChanges = (await allHistory(a)).filter((c) => !changesBefore.includes(c.changeId));
    expect({
      uploaded: data.uploaded,
      added: added.length,
      hasPng: addedBytes.some((x) => same(x, PNG)),
      hasJpeg: addedBytes.some((x) => same(x, JPEG)),
      changes: newChanges.map((c) => ({ changeId: c.changeId, actorType: c.actorType, principalId: c.principalId, clientName: c.clientName })),
    }).toEqual({
      uploaded: 2,
      added: 2,
      hasPng: true,
      hasJpeg: true,
      changes: [{ changeId: data.changeId, actorType: 'user', principalId: `link:${linkId}`, clientName: 'Capture link' }],
    });

    await a.ok('undo_change', { changeId: data.changeId });
    expect((await photosOf(a, s.drill.id)).map((f) => f.id).sort()).toEqual([...before].sort());
  });

  test('R17 a webp photo is accepted', async () => {
    const l = await captureLink(a, { itemId: s.lamp.id });
    const before = (await photosOf(a, s.lamp.id)).length;
    const data = await okUpload(l.token, [{ bytes: WEBP, type: 'image/webp', name: 'lamp.webp' }]);
    expect({ uploaded: data.uploaded, photos: (await photosOf(a, s.lamp.id)).length }).toEqual({ uploaded: 1, photos: before + 1 });
  });

  test('R13 R17 /activity shows the upload as a "Capture link" change', async () => {
    const l = await captureLink(a, { itemId: s.lamp.id });
    const data = await okUpload(l.token, [pngPhoto('activity.png')]);
    const change = (await allHistory(a)).find((c) => c.changeId === data.changeId) as ChangeOut;
    const p = await page(owner, '/activity');
    const row = rowOf(p.html, escapeHtml(String(change.summary))) ?? '';
    expect({ status: p.status, row: row.length > 0, client: row.includes('Capture link') }).toEqual({ status: 200, row: true, client: true });
  });

  // inferred: the request is one change, so one bad photo refuses the whole request; refusals are
  // 400 { error, code: INVALID_INPUT } (CLAUDE.md, DomainError → 400).
  // Every row has all three columns: Jest hands a short row's missing argument a `done` callback.
  const INVALID: Array<[string, () => Promise<Photo[]>, Record<string, string>]> = [
    ['a non-image declared image/png', async () => [{ bytes: TEXT, type: 'image/png', name: 'x.png' }], {}],
    ['a GIF (an image of a type not accepted)', async () => [{ bytes: GIF, type: 'image/gif', name: 'x.gif' }], {}],
    ['a photo over 10 MB', async () => [{ bytes: await pngOfSize(MAX_PHOTO_BYTES + 1), type: 'image/png', name: 'big.png' }], {}],
    ['a zero-byte photo', async () => [{ bytes: new Uint8Array(0), type: 'image/png', name: 'empty.png' }], {}],
    ['no photo field', async () => [], { note: 'nothing attached' }],
    ['a good photo beside a non-image', async () => [pngPhoto(), { bytes: TEXT, type: 'image/jpeg', name: 'x.jpg' }], {}],
  ];
  test.each(INVALID)('R17 %s → 400 INVALID_INPUT; nothing written', async (label, photos, extra) => {
    const l = await captureLink(a, { itemId: s.drill.id });
    const control = await upload(l.token, [pngPhoto('control.png')]);
    const before = { photos: (await photosOf(a, s.drill.id)).length, changes: await historyIds() };
    const r = await upload(l.token, await photos(), appOrigin(), extra);
    expect({
      label,
      control: accepted(control.status),
      status: r.status,
      code: r.body.code,
      error: typeof r.body.error,
      photos: (await photosOf(a, s.drill.id)).length,
      changes: await historyIds(),
    }).toEqual({ label, control: true, status: 400, code: 'INVALID_INPUT', error: 'string', ...before });
  });

  test('R17 a photo of exactly 10 MB is accepted (boundary)', async () => {
    const l = await captureLink(a, { itemId: s.lamp.id });
    const r = await upload(l.token, [{ bytes: await pngOfSize(MAX_PHOTO_BYTES), type: 'image/png', name: 'max.png' }]);
    expect({ accepted: accepted(r.status), body: r.body }).toEqual({ accepted: true, body: { data: { uploaded: 1, changeId: expect.any(String) } } });
  }, 60_000);

  test.each(FOREIGN_ORIGINS)('R17 R13 an upload from Origin %s → 403; nothing written', async (origin) => {
    const l = await captureLink(a, { itemId: s.drill.id });
    const control = await upload(l.token, [pngPhoto()]);
    const before = { photos: (await photosOf(a, s.drill.id)).length, changes: await historyIds() };
    const r = await upload(l.token, [pngPhoto()], origin);
    expect({ control: accepted(control.status), status: r.status, photos: (await photosOf(a, s.drill.id)).length, changes: await historyIds() }).toEqual({
      control: true,
      status: 403,
      ...before,
    });
  });
});

describe('R17 upload to a place link; list_captures', () => {
  test('R17 captures listed oldest first with placeId, mimeType, size, filename; other places and users never see them', async () => {
    const box = await freshContainer('Capture box r17');
    const l = await captureLink(a, { placeId: box.id });
    const first = await okUpload(l.token, [pngPhoto('one.png')]);
    const second = await okUpload(l.token, [jpegPhoto('two.jpg')]);
    const listed = await listAll(a, box.id);
    expect({ first: first.uploaded, second: second.uploaded, listed: listed.map((c) => ({ placeId: c.placeId, mimeType: c.mimeType, size: c.size, filename: c.filename })) }).toEqual({
      first: 1,
      second: 1,
      listed: [
        { placeId: box.id, mimeType: 'image/png', size: PNG.length, filename: 'one.png' },
        { placeId: box.id, mimeType: 'image/jpeg', size: JPEG.length, filename: 'two.jpg' },
      ],
    });
    expect(Date.parse(listed[0].createdAt)).toBeLessThanOrEqual(Date.parse(listed[1].createdAt));
    const ids = listed.map((c) => c.id);
    expect({
      sibling: (await listAll(a, s.bin3.id)).filter((c) => ids.includes(c.id)),
      foreign: (await b.err('list_captures', { placeId: box.id })).code,
    }).toEqual({ sibling: [], foreign: 'NOT_FOUND' });
  });

  test('R17 R2 list_captures of another user’s place, or an unknown one → NOT_FOUND', async () => {
    expect({
      control: Array.isArray((await a.ok<CapturesPage>('list_captures', { placeId: s.bin3.id })).captures),
      foreign: (await a.err('list_captures', { placeId: sb.bin3.id })).code,
      unknown: (await a.err('list_captures', { placeId: crypto.randomUUID() })).code,
    }).toEqual({ control: true, foreign: 'NOT_FOUND', unknown: 'NOT_FOUND' });
  });

  test('R17 R3 one change per request, actor user / link:<id> / "Capture link"; get_history({ placeId }) includes it', async () => {
    const box = await freshContainer('History box r17');
    const l = await captureLink(a, { placeId: box.id });
    const linkId = (await newestCaptureLink(ownerId)).id;
    const before = await historyIds();
    const data = await okUpload(l.token, [pngPhoto(), jpegPhoto()]);
    const fresh = (await allHistory(a)).filter((c) => !before.includes(c.changeId));
    const placeHistory = (await allHistory(a, { placeId: box.id })).map((c) => c.changeId);
    expect({
      uploaded: data.uploaded,
      fresh: fresh.map((c) => ({ id: c.changeId, actorType: c.actorType, principalId: c.principalId, clientName: c.clientName })),
      inPlaceHistory: placeHistory.includes(data.changeId),
    }).toEqual({
      uploaded: 2,
      fresh: [{ id: data.changeId, actorType: 'user', principalId: `link:${linkId}`, clientName: 'Capture link' }],
      inPlaceHistory: true,
    });
  });

  // inferred: undo of a place upload removes its captures (R4: every row the change touched is restored).
  test('R4 undo of a place upload: its captures leave list_captures', async () => {
    const box = await freshContainer('Undo box r17');
    const l = await captureLink(a, { placeId: box.id });
    const data = await okUpload(l.token, [pngPhoto()]);
    const listed = (await listAll(a, box.id)).length;
    await a.ok('undo_change', { changeId: data.changeId });
    expect({ listed, after: (await listAll(a, box.id)).length }).toEqual({ listed: 1, after: 0 });
  });

  // inferred: `since` keeps captures created at or after the instant.
  test('R17 since: only captures uploaded after the instant', async () => {
    const box = await freshContainer('Since box r17');
    const l = await captureLink(a, { placeId: box.id });
    await okUpload(l.token, [pngPhoto('early.png')]);
    await new Promise((r) => setTimeout(r, 1100));
    const mark = new Date().toISOString();
    await new Promise((r) => setTimeout(r, 1100));
    await okUpload(l.token, [jpegPhoto('late-1.jpg'), pngPhoto('late-2.png')]);
    const all = await listAll(a, box.id);
    const since = await listAll(a, box.id, { since: mark });
    expect({ all: all.map((c) => c.filename), since: since.map((c) => c.filename) }).toEqual({
      all: ['early.png', 'late-1.jpg', 'late-2.png'],
      since: ['late-1.jpg', 'late-2.png'],
    });
  });

  test('R17 R9 since that is not an ISO instant → INVALID_INPUT naming since', async () => {
    const e = await a.err('list_captures', { placeId: s.bin3.id, since: 'yesterday' });
    expect({ code: e.code, field: e.field }).toEqual({ code: 'INVALID_INPUT', field: 'since' });
  });

  test('R17 cursor: following nextCursor yields every capture once, oldest first', async () => {
    const box = await freshContainer('Cursor box r17');
    const l = await captureLink(a, { placeId: box.id });
    const names: string[] = [];
    for (let req = 0; req < 6; req++) {
      const batch = Array.from({ length: 5 }, (_, i) => pngPhoto(`c-${String(req * 5 + i).padStart(2, '0')}.png`));
      names.push(...batch.map((p) => p.name));
      await okUpload(l.token, batch);
    }
    const all = await listAll(a, box.id);
    expect({ count: all.length, unique: new Set(all.map((c) => c.id)).size }).toEqual({ count: 30, unique: 30 });
    // Within one request the order is the upload's; across requests, oldest first.
    const requestOf = (f: string | null) => Math.floor(Number(String(f).slice(2, 4)) / 5);
    const reqs = all.map((c) => requestOf(c.filename));
    expect(reqs).toEqual([...reqs].sort((x, y) => x - y));
    expect(new Set(all.map((c) => c.filename))).toEqual(new Set(names));
  }, 60_000);

  // inferred: a cursor the server did not issue is INVALID_INPUT naming cursor (search_items does the same).
  test('R17 R9 a junk cursor → INVALID_INPUT naming cursor', async () => {
    const e = await a.err('list_captures', { placeId: s.bin3.id, cursor: 'not-a-cursor' });
    expect({ code: e.code, field: e.field }).toEqual({ code: 'INVALID_INPUT', field: 'cursor' });
  });
});

describe('R17 add_items with captureIds', () => {
  async function capturesOn(name: string, photos: Photo[]) {
    const box = await freshContainer(name);
    const l = await captureLink(a, { placeId: box.id });
    await okUpload(l.token, photos);
    return { box, captures: await listAll(a, box.id) };
  }

  test('R17 R4 captures become the item’s photos and leave list_captures; undo restores them and removes the item', async () => {
    const { box, captures } = await capturesOn('Add box r17', [pngPhoto(), jpegPhoto()]);
    const ids = captures.map((c) => c.id);
    const res = await a.ok<{ changeId: string; items: ItemOut[] }>('add_items', {
      items: [{ name: 'Captured kettle r17', placeId: box.id, captureIds: ids }],
    });
    const photos = await photosOf(a, res.items[0].id);
    const bytes = await Promise.all(photos.map(bytesOf));
    expect({
      photos: photos.length,
      kinds: photos.map((f) => f.kind),
      png: bytes.some((x) => same(x, PNG)),
      jpeg: bytes.some((x) => same(x, JPEG)),
      listed: (await listAll(a, box.id)).map((c) => c.id),
    }).toEqual({ photos: 2, kinds: ['photo', 'photo'], png: true, jpeg: true, listed: [] });

    await a.ok('undo_change', { changeId: res.changeId });
    expect({
      item: (await a.err('get_item', { itemId: res.items[0].id })).code,
      listed: (await listAll(a, box.id)).map((c) => c.id).sort(),
    }).toEqual({ item: 'NOT_FOUND', listed: [...ids].sort() });
  });

  test('R17 a processed capture → CONFLICT naming captureIds; nothing written', async () => {
    const { box, captures } = await capturesOn('Conflict box r17', [pngPhoto()]);
    await a.ok('add_items', { items: [{ name: 'First owner r17', placeId: box.id, captureIds: [captures[0].id] }] });
    const before = await historyIds();
    const e = await a.err('add_items', { items: [{ name: 'Second owner r17', placeId: box.id, captureIds: [captures[0].id] }] });
    expect({ code: e.code, named: e.message.includes('captureIds'), changes: await historyIds() }).toEqual({
      code: 'CONFLICT',
      named: true,
      changes: before,
    });
  });

  test('R17 R2 another user’s capture or an unknown id → NOT_FOUND; the capture stays unprocessed', async () => {
    const { box, captures } = await capturesOn('Foreign box r17', [pngPhoto()]);
    const theirs = await b.err('add_items', { items: [{ name: 'Thief r17b', captureIds: [captures[0].id] }] });
    const unknown = await a.err('add_items', { items: [{ name: 'Ghost r17', captureIds: [crypto.randomUUID()] }] });
    expect({ theirs: theirs.code, unknown: unknown.code, listed: (await listAll(a, box.id)).map((c) => c.id) }).toEqual({
      theirs: 'NOT_FOUND',
      unknown: 'NOT_FOUND',
      listed: [captures[0].id],
    });
  });

  test('R17 the same capture twice in one call → INVALID_INPUT; nothing written', async () => {
    const { box, captures } = await capturesOn('Twice box r17', [pngPhoto()]);
    const before = await historyIds();
    const e = await a.err('add_items', { items: [{ name: 'Twice r17', captureIds: [captures[0].id, captures[0].id] }] });
    expect({ code: e.code, changes: await historyIds(), listed: (await listAll(a, box.id)).length }).toEqual({
      code: 'INVALID_INPUT',
      changes: before,
      listed: 1,
    });
  });
});

describe('R17 analyze_photo with captureId', () => {
  type Sent = { messages: Array<{ content: Array<{ type: string; source?: { data?: string; media_type?: string } }> }> };
  const reply = JSON.stringify([{ name: 'Kettle', category: 'Kitchen', description: 'Steel', estimatedValue: 30, confidence: 0.8 }]);
  const reset = () => fetch(`${process.env.FAKE_ANTHROPIC_URL}/__fake/reset`, { method: 'POST' });
  const sentImage = async () => {
    const [sent] = (await fakeAnthropic.requests()).slice(-1) as Sent[];
    return sent?.messages[0]?.content.find((c) => c.type === 'image')?.source;
  };

  test('R17 R8 the requested capture’s bytes reach the model; candidates come back; also once processed', async () => {
    const box = await freshContainer('Analyze box r17');
    const l = await captureLink(a, { placeId: box.id });
    await okUpload(l.token, [pngPhoto('red.png'), jpegPhoto('blue.jpg')]);
    const captures = await listAll(a, box.id);
    const blue = captures.find((c) => c.filename === 'blue.jpg') as CaptureOut;

    await reset();
    await fakeAnthropic.reply(reply);
    const res = await a.ok<{ candidates: Array<{ name: string }> }>('analyze_photo', { captureId: blue.id });
    const sent = await sentImage();
    expect({ names: res.candidates.map((c) => c.name), data: sent?.data }).toEqual({
      names: ['Kettle'],
      data: Buffer.from(JPEG).toString('base64'),
    });

    await a.ok('add_items', { items: [{ name: 'Blue r17', placeId: box.id, captureIds: [blue.id] }] });
    await reset();
    await fakeAnthropic.reply(reply);
    await a.ok('analyze_photo', { captureId: blue.id });
    expect((await sentImage())?.data).toBe(Buffer.from(JPEG).toString('base64'));
  });

  test('R17 R2 another user’s capture → NOT_FOUND and no vision call', async () => {
    const box = await freshContainer('Private box r17');
    const l = await captureLink(a, { placeId: box.id });
    await okUpload(l.token, [pngPhoto()]);
    const [c] = await listAll(a, box.id);
    await reset();
    const e = await b.err('analyze_photo', { captureId: c.id });
    expect({ code: e.code, calls: (await fakeAnthropic.requests()).length }).toEqual({ code: 'NOT_FOUND', calls: 0 });
  });
});

describe('R17 expiry and wrong kinds → 404, nothing written', () => {
  test('R17 an expired capture link: screen 404 and upload 404, same as an unknown token; nothing written', async () => {
    const l = await captureLink(a, { itemId: s.drill.id });
    const linkId = (await newestCaptureLink(ownerId)).id;
    expect({ screen: (await page(new Session(), `/capture/${l.token}`)).status, upload: accepted((await upload(l.token, [pngPhoto()])).status) }).toEqual({
      screen: 200,
      upload: true,
    });
    await expireCaptureLink(linkId);
    const before = { photos: (await photosOf(a, s.drill.id)).length, changes: await historyIds() };
    const unknown = unknownToken('cl_');
    const screen = await page(new Session(), `/capture/${l.token}`);
    const unknownScreen = await page(new Session(), `/capture/${unknown}`);
    const up = await upload(l.token, [pngPhoto()]);
    const unknownUp = await upload(unknown, [pngPhoto()]);
    expect({
      screen: screen.status,
      sameScreen: screen.text === unknownScreen.text,
      upload: up.status,
      sameUpload: JSON.stringify(up.body) === JSON.stringify(unknownUp.body),
      photos: (await photosOf(a, s.drill.id)).length,
      changes: await historyIds(),
    }).toEqual({ screen: 404, sameScreen: true, upload: 404, sameUpload: true, ...before });
  });

  test('R16 R17 a view token at /capture/ and a capture token at /v/ → 404', async () => {
    const cap = await captureLink(a, { itemId: s.drill.id });
    const view = await a.ok<ViewLinkOut>('get_view_link', { view: 'item', id: s.drill.id });
    const vt = tokenOf(view.url);
    expect({
      captureScreen: (await page(new Session(), `/capture/${cap.token}`)).status,
      viewPage: (await page(new Session(), `/v/${vt}`)).status,
      viewAtCapture: (await page(new Session(), `/capture/${vt}`)).status,
      viewUpload: (await upload(vt, [pngPhoto()])).status,
      captureAtView: (await page(new Session(), `/v/${cap.token}`)).status,
    }).toEqual({ captureScreen: 200, viewPage: 200, viewAtCapture: 404, viewUpload: 404, captureAtView: 404 });
  });
});

describe('R13 the Capture screen', () => {
  // inferred: the file input is one <input type="file"> carrying accept, capture and multiple.
  const fileInput = (html: string) => /<input\b[^>]*type="file"[^>]*>/i.exec(html)?.[0] ?? '';

  test.each([
    ['an item', () => ({ itemId: s.drill.id }), 'Drill r17', 'Home r17 › Garage › Bin 3'],
    ['a place', () => ({ placeId: s.bin3.id }), 'Bin 3', 'Home r17 › Garage › Bin 3'],
  ])('R13 R17 %s target: name, path and a camera file input; no sign-in needed', async (_label, args, name, path) => {
    const l = await captureLink(a, args());
    const p = await page(new Session(), `/capture/${l.token}`);
    const input = fileInput(p.html);
    expect({
      status: p.status,
      name: p.text.includes(name),
      path: hasPath(p.text, path),
      input: input.length > 0,
      accept: /\baccept="image\/\*"/.test(input),
      capture: /\bcapture="environment"/.test(input),
      multiple: /\bmultiple\b/.test(input),
    }).toEqual({ status: 200, name: true, path: true, input: true, accept: true, capture: true, multiple: true });
  });
});

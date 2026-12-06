import { InprocAgent } from '../../support/inproc-mcp';
import { APP, bootOAuth, sessionCookie } from '../../support/oauth-inproc';
import {
  GIF,
  MAX_PHOTO_BYTES,
  TEXT,
  captureRows,
  expireCaptureLink,
  expireViewLink,
  jpeg,
  newestCaptureLink,
  newestViewLink,
  png,
  pngOfSize,
  tokenOf,
  unknownToken,
  viewLinkRows,
  webp,
  type CaptureLinkOut,
  type CapturesPage,
  type Photo,
  type ViewLinkOut,
} from '../../support/links';
import { accepted, answer, callRoute, fileInproc, uploadInproc } from '../../support/links-inproc';
import { PNG_B64, allHistory, seed, type FileOut, type ItemDetail, type Seed } from '../../support/mcp';
import { withTestSql } from '../../support/sql';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// plan-w6.md, Web, in process: capture upload validation (≤ 10 MB, jpeg/png/webp by magic bytes, one
// change per request as user / link:<id> / "Capture link"); token resolution for the capture route and
// the view file route (unknown, malformed, expired, revoked, wrong kind → one identical 404); Settings
// revocation routes `DELETE /api/view-links/[id]` and `DELETE /api/view-links` (session, R2, CSRF Origin).

let owner: InprocAgent;
let s: Seed;
let photo: FileOut;
let PNG: Uint8Array;

beforeAll(async () => {
  await bootOAuth();
  owner = await InprocAgent.connect();
  s = await seed(owner, ' lr');
  photo = (
    await owner.ok<{ file: FileOut }>('attach_file', { itemId: s.drill.id, kind: 'photo', base64: PNG_B64, mimeType: 'image/png' })
  ).file;
  PNG = await png();
});
afterAll(async () => {
  await owner?.close();
});

const pngPhoto = (name = 'p.png'): Photo => ({ bytes: PNG, type: 'image/png', name });
const itemCaptureLink = async () => {
  const out = await owner.ok<CaptureLinkOut>('create_capture_link', { itemId: s.drill.id });
  return { token: tokenOf(out.url), id: (await newestCaptureLink(owner.userId)).id };
};
const itemViewLink = async () => {
  const out = await owner.ok<ViewLinkOut>('get_view_link', { view: 'item', id: s.drill.id });
  return { token: tokenOf(out.url), id: (await newestViewLink(owner.userId)).id };
};
const photos = async () => (await owner.ok<ItemDetail>('get_item', { itemId: s.drill.id })).photos;
const historyIds = async () => (await allHistory(owner)).map((c) => c.changeId);

describe('R17 capture upload validation', () => {
  const GOOD: Array<[string, () => Promise<Photo[]>, string[]]> = [
    ['one png', async () => [pngPhoto()], ['image/png']],
    ['a jpeg', async () => [{ bytes: await jpeg(), type: 'image/jpeg', name: 'j.jpg' }], ['image/jpeg']],
    ['a webp', async () => [{ bytes: await webp(), type: 'image/webp', name: 'w.webp' }], ['image/webp']],
    // inferred: the type is judged by magic bytes, so a png sent as image/jpeg is stored as image/png.
    ['png bytes declared image/jpeg', async () => [{ bytes: PNG, type: 'image/jpeg', name: 'odd.jpg' }], ['image/png']],
    ['exactly 10 MB', async () => [{ bytes: await pngOfSize(MAX_PHOTO_BYTES), type: 'image/png', name: 'max.png' }], ['image/png']],
    ['three at once', async () => [pngPhoto('1.png'), pngPhoto('2.png'), pngPhoto('3.png')], ['image/png', 'image/png', 'image/png']],
  ];
  test.each(GOOD)('R17 R3 %s → accepted; photos added; one change as user / link:<id> / Capture link', async (label, make, types) => {
    const link = await itemCaptureLink();
    const before = { photos: (await photos()).map((f) => f.id), changes: await historyIds() };
    const r = await uploadInproc(link.token, await make());
    const data = (r.body.data ?? {}) as { uploaded?: number; changeId?: string };
    const added = (await photos()).filter((f) => !before.photos.includes(f.id));
    const fresh = (await allHistory(owner)).filter((c) => !before.changes.includes(c.changeId));
    const rows = await withTestSql(
      (sql) => sql<{ mime_type: string }[]>`select mime_type from item_files where id = any(${added.map((f) => f.id)}::uuid[]) order by mime_type`
    );
    expect({
      label,
      accepted: accepted(r.status),
      uploaded: data.uploaded,
      added: added.length,
      types: rows.map((x) => x.mime_type),
      changes: fresh.map((c) => ({ id: c.changeId, actorType: c.actorType, principalId: c.principalId, clientName: c.clientName })),
    }).toEqual({
      label,
      accepted: true,
      uploaded: types.length,
      added: types.length,
      types: [...types].sort(),
      changes: [{ id: data.changeId, actorType: 'user', principalId: `link:${link.id}`, clientName: 'Capture link' }],
    });
  }, 60_000);

  const BAD: Array<[string, () => Promise<Photo[]>]> = [
    ['text declared image/png', async () => [{ bytes: TEXT, type: 'image/png', name: 'x.png' }]],
    ['a GIF', async () => [{ bytes: GIF, type: 'image/gif', name: 'x.gif' }]],
    ['10 MB + 1 byte', async () => [{ bytes: await pngOfSize(MAX_PHOTO_BYTES + 1), type: 'image/png', name: 'big.png' }]],
    ['a zero-byte photo', async () => [{ bytes: new Uint8Array(0), type: 'image/png', name: 'empty.png' }]],
    ['no photo field', async () => []],
    ['a good photo, then text', async () => [pngPhoto(), { bytes: TEXT, type: 'image/jpeg', name: 'x.jpg' }]],
    ['text, then a good photo', async () => [{ bytes: TEXT, type: 'image/jpeg', name: 'x.jpg' }, pngPhoto()]],
  ];
  // inferred: refusals are 400 { error, code: INVALID_INPUT }; one bad photo refuses the request.
  test.each(BAD)('R17 %s → 400 INVALID_INPUT; nothing written', async (label, make) => {
    const link = await itemCaptureLink();
    const control = await uploadInproc(link.token, [pngPhoto()]);
    const before = { photos: (await photos()).length, changes: await historyIds() };
    const r = await uploadInproc(link.token, await make());
    expect({
      label,
      control: accepted(control.status),
      status: r.status,
      code: r.body.code,
      error: typeof r.body.error,
      photos: (await photos()).length,
      changes: await historyIds(),
    }).toEqual({ label, control: true, status: 400, code: 'INVALID_INPUT', error: 'string', ...before });
  }, 60_000);

  test('R17 a place link holds captures, not photos; one change for the request', async () => {
    const out = await owner.ok<CaptureLinkOut>('create_capture_link', { placeId: s.office.id });
    const before = { lamp: (await owner.ok<ItemDetail>('get_item', { itemId: s.lamp.id })).photos.length, changes: await historyIds() };
    const r = await uploadInproc(tokenOf(out.url), [pngPhoto('a.png'), pngPhoto('b.png')]);
    const listed = await owner.ok<CapturesPage>('list_captures', { placeId: s.office.id });
    const linkId = (await newestCaptureLink(owner.userId)).id;
    const rows = (await captureRows(owner.userId)).filter((c) => listed.captures.some((l) => l.id === c.id));
    expect({
      accepted: accepted(r.status),
      listed: listed.captures.map((c) => c.filename),
      rows: rows.map((c) => ({ place: c.place_id, link: c.link_id, processed: c.processed_at, item: c.item_id })),
      lamp: (await owner.ok<ItemDetail>('get_item', { itemId: s.lamp.id })).photos.length,
      newChanges: (await historyIds()).filter((id) => !before.changes.includes(id)).length,
    }).toEqual({
      accepted: true,
      listed: ['a.png', 'b.png'],
      rows: Array(2).fill({ place: s.office.id, link: linkId, processed: null, item: null }),
      lamp: before.lamp,
      newChanges: 1,
    });
  });
});

describe('R16 R17 token resolution: one identical 404 for every cause', () => {
  test('R17 capture route: unknown, malformed, expired and view tokens → the same 404; nothing written', async () => {
    const live = await itemCaptureLink();
    const expired = await itemCaptureLink();
    const view = await itemViewLink();
    const control = await uploadInproc(expired.token, [pngPhoto()]);
    await expireCaptureLink(expired.id);
    const before = { photos: (await photos()).length, changes: await historyIds() };
    const refusals = [];
    for (const token of [unknownToken('cl_'), 'cl_short', 'abc', expired.token, view.token]) {
      refusals.push(await uploadInproc(token, [pngPhoto()]));
    }
    const after = { photos: (await photos()).length, changes: await historyIds() };
    const stillLive = await uploadInproc(live.token, [pngPhoto()]);
    expect({
      control: accepted(control.status),
      statuses: refusals.map((r) => r.status),
      distinct: new Set(refusals.map((r) => r.text)).size,
      unchanged: JSON.stringify(after) === JSON.stringify(before),
      live: accepted(stillLive.status),
    }).toEqual({ control: true, statuses: [404, 404, 404, 404, 404], distinct: 1, unchanged: true, live: true });
  });

  test('R16 file route: unknown, malformed, expired, revoked and capture tokens → the same 404', async () => {
    const expired = await itemViewLink();
    const revoked = await itemViewLink();
    const capture = await itemCaptureLink();
    const control = [await fileInproc(expired.token, photo.id), await fileInproc(revoked.token, photo.id)].map((r) => r.status);
    await expireViewLink(expired.id);
    await withTestSql((sql) => sql`update view_links set revoked_at = now() where id = ${revoked.id}`);
    const refusals = [];
    for (const token of [unknownToken('vl_'), 'vl_short', 'abc', expired.token, revoked.token, capture.token]) {
      refusals.push(await answer(await fileInproc(token, photo.id)));
    }
    expect({
      control,
      statuses: refusals.map((r) => r.status),
      distinct: new Set(refusals.map((r) => r.text)).size,
    }).toEqual({ control: [200, 200], statuses: [404, 404, 404, 404, 404, 404], distinct: 1 });
  });

  test('R16 file route: a malformed file id → the same 404 as an unknown one', async () => {
    const l = await itemViewLink();
    const ok = await fileInproc(l.token, photo.id);
    const unknown = await answer(await fileInproc(l.token, crypto.randomUUID()));
    const junk = await answer(await fileInproc(l.token, 'not-a-uuid'));
    expect({ ok: ok.status, unknown: unknown.status, junk: junk.status, same: unknown.text === junk.text }).toEqual({
      ok: 200,
      unknown: 404,
      junk: 404,
      same: true,
    });
  });
});

describe('R13 R16 Settings revocation routes', () => {
  const origin = new URL(APP).origin;
  const del = async (userId: string | null, path: string, params: Record<string, string>, from: string | null = origin) =>
    answer(
      await callRoute(path === '/api/view-links' ? 'viewLinks' : 'viewLink', 'DELETE', path, params, {
        headers: {
          ...(userId ? { cookie: await sessionCookie(userId) } : {}),
          ...(from === null ? {} : { origin: from }),
        },
      })
    );
  const revokedOf = async (userId: string) =>
    Object.fromEntries((await viewLinkRows(userId)).map((r) => [r.id, r.revoked_at !== null]));

  test('R16 revoke one: only that link; the file route then 404s', async () => {
    const one = await itemViewLink();
    const two = await itemViewLink();
    const r = await del(owner.userId, `/api/view-links/${one.id}`, { id: one.id });
    const revoked = await revokedOf(owner.userId);
    expect({
      status: r.status,
      one: revoked[one.id],
      two: revoked[two.id],
      oneFile: (await fileInproc(one.token, photo.id)).status,
      twoFile: (await fileInproc(two.token, photo.id)).status,
    }).toEqual({ status: 200, one: true, two: false, oneFile: 404, twoFile: 200 });
  });

  test('R16 R2 revoke all: every link of the user; another user’s link untouched', async () => {
    const other = await InprocAgent.connect();
    await other.ok('get_view_link', { view: 'activity' });
    const theirs = await newestViewLink(other.userId);
    await other.close();
    await itemViewLink();
    await itemViewLink();
    const r = await del(owner.userId, '/api/view-links', {});
    expect({
      status: r.status,
      mine: Object.values(await revokedOf(owner.userId)).every(Boolean),
      theirs: (await revokedOf(other.userId))[theirs.id],
    }).toEqual({ status: 200, mine: true, theirs: false });
  });

  test('R16 R2 revoking another user’s link or an unknown id → 404; nothing revoked', async () => {
    const mine = await itemViewLink();
    const intruder = await InprocAgent.connect();
    const foreign = await del(intruder.userId, `/api/view-links/${mine.id}`, { id: mine.id });
    const unknownId = crypto.randomUUID();
    const unknown = await del(owner.userId, `/api/view-links/${unknownId}`, { id: unknownId });
    await intruder.close();
    expect({ foreign: foreign.status, unknown: unknown.status, revoked: (await revokedOf(owner.userId))[mine.id] }).toEqual({
      foreign: 404,
      unknown: 404,
      revoked: false,
    });
  });

  test('R13 no session → 401; nothing revoked', async () => {
    const mine = await itemViewLink();
    const one = await del(null, `/api/view-links/${mine.id}`, { id: mine.id });
    const all = await del(null, '/api/view-links', {});
    expect({ one: one.status, all: all.status, revoked: (await revokedOf(owner.userId))[mine.id] }).toEqual({ one: 401, all: 401, revoked: false });
  });

  test.each([
    ['other host', 'https://evil.example'],
    ['other scheme', 'http://inventory.inproc.example'],
    ['null', 'null'],
  ])('R13 CSRF: Origin %s → 403 FORBIDDEN on both routes; nothing revoked', async (_kind, from) => {
    const mine = await itemViewLink();
    const one = await del(owner.userId, `/api/view-links/${mine.id}`, { id: mine.id }, from);
    const all = await del(owner.userId, '/api/view-links', {}, from);
    expect({ one: [one.status, one.body.code], all: [all.status, all.body.code], revoked: (await revokedOf(owner.userId))[mine.id] }).toEqual({
      one: [403, 'FORBIDDEN'],
      all: [403, 'FORBIDDEN'],
      revoked: false,
    });
  });
});

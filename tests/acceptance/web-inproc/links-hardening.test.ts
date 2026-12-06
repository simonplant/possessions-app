import { InprocAgent } from '../../support/inproc-mcp';
import { APP, bootOAuth, sessionCookie } from '../../support/oauth-inproc';
import {
  newestViewLink,
  png,
  tokenOf,
  unknownToken,
  type CaptureLinkOut,
  type CapturesPage,
  type Photo,
  type ViewLinkOut,
} from '../../support/links';
import { accepted, answer, callRoute, fileInproc, logged, uploadInproc } from '../../support/links-inproc';
import { PNG_B64, seed, type FileOut, type ItemOut, type PlaceOut, type Seed } from '../../support/mcp';
import { withTestSql } from '../../support/sql';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// In process: R16 revocation is final (`DELETE /api/view-links/[id]`, plan-w6.md, Web); R17 upload
// filenames (`captures.filename` null, plan-w6.md, Schema; `list_captures` → `filename`); R23 no token in
// the log of a failing token route (plan-w6.md, Tokens: "Logs carry link ids, never tokens").

let owner: InprocAgent;
let s: Seed;
let PNG: Uint8Array;

beforeAll(async () => {
  await bootOAuth();
  owner = await InprocAgent.connect();
  s = await seed(owner, ' lh');
  PNG = await png();
});
afterAll(async () => {
  await owner?.close();
});

const origin = new URL(APP).origin;
const del = async (path: string, params: Record<string, string>) =>
  answer(
    await callRoute(path === '/api/view-links' ? 'viewLinks' : 'viewLink', 'DELETE', path, params, {
      headers: { cookie: await sessionCookie(owner.userId), origin },
    })
  );
/** revoked_at of each of the owner's view links as database text (microseconds kept). */
const revokedAt = () =>
  withTestSql(async (sql) =>
    Object.fromEntries(
      (await sql<{ id: string; r: string | null }[]>`
        select id, revoked_at::text as r from view_links where user_id = ${owner.userId}`).map((x) => [x.id, x.r])
    )
  );
const viewLink = async () => {
  await owner.ok<ViewLinkOut>('get_view_link', { view: 'activity' });
  return (await newestViewLink(owner.userId)).id;
};
const tick = () => new Promise((r) => setTimeout(r, 20));

describe('R16 revocation is final', () => {
  // inferred: revoking an already revoked link answers 404 (no active link by that id) or 200; either way
  // its revoked_at does not move.
  test('R16 revoking a revoked link again, then revoke-all: revoked_at never moves', async () => {
    const id = await viewLink();
    const first = await del(`/api/view-links/${id}`, { id });
    const at = (await revokedAt())[id];
    await tick();
    const again = await del(`/api/view-links/${id}`, { id });
    const afterAgain = (await revokedAt())[id];
    await tick();
    const all = await del('/api/view-links', {});
    const afterAll = (await revokedAt())[id];
    expect({
      first: first.status,
      set: typeof at,
      again: [200, 404].includes(again.status),
      afterAgain,
      all: all.status,
      afterAll,
    }).toEqual({ first: 200, set: 'string', again: true, afterAgain: at, all: 200, afterAll: at });
  });

  test('R16 revoke-all twice: the second leaves every revoked_at where the first put it', async () => {
    await viewLink();
    await viewLink();
    await del('/api/view-links', {});
    const once = await revokedAt();
    await tick();
    const r = await del('/api/view-links', {});
    expect({ status: r.status, all: Object.values(once).every((v) => v !== null), same: await revokedAt() }).toEqual({
      status: 200,
      all: true,
      same: once,
    });
  });

  test.each([['not-a-uuid'], ['123'], ['00000000-0000-0000-0000-00000000000g']])(
    'R16 R2 a non-UUID id %s → 404; nothing revoked',
    async (bad) => {
      const id = await viewLink();
      const before = await revokedAt();
      const r = await del(`/api/view-links/${bad}`, { id: bad });
      expect({ status: r.status, live: (await revokedAt())[id], same: await revokedAt() }).toEqual({ status: 404, live: null, same: before });
    }
  );
});

describe('R17 upload filenames', () => {
  const box = async (name: string) =>
    (await owner.ok<{ place: PlaceOut }>('create_place', { kind: 'container', name, parentId: s.garage.id })).place;
  const dbNames = (placeId: string) =>
    withTestSql(async (sql) =>
      (await sql<{ filename: string | null }[]>`select filename from captures where place_id = ${placeId} order by created_at, id`).map((r) => r.filename)
    );

  // inferred: "blank" is whitespace-only; any other name is stored as sent, spaces included.
  // A missing or empty filename is not expressible as a photo: FormData names a Blob "blob", and the
  // request's multipart parser reads a part with no or an empty `filename` as a text field, not a file.
  const CASES: Array<[string, string[], Array<string | null>]> = [
    ['blank names → null', [' ', '   ', '\t'], [null, null, null]],
    [
      'other names kept verbatim',
      ['Küche Regal 3.jpg', 'inner  spaces .png', 'IMG_0001.HEIC.png', 'ünï cødé 📷.png'],
      ['Küche Regal 3.jpg', 'inner  spaces .png', 'IMG_0001.HEIC.png', 'ünï cødé 📷.png'],
    ],
    // The request parser keeps leading and trailing spaces (a `File` named '  x ' arrives as '  x ').
    ['leading and trailing spaces kept verbatim', ['  lead.png', 'trail.png  '], ['  lead.png', 'trail.png  ']],
  ];
  test.each(CASES)('R17 %s, in list_captures and the row', async (label, sent, want) => {
    const place = await box(`Names ${label.slice(0, 12)} lh`);
    const l = await owner.ok<CaptureLinkOut>('create_capture_link', { placeId: place.id });
    for (const name of sent) {
      const up = await uploadInproc(tokenOf(l.url), [{ bytes: PNG, type: 'image/png', name }]);
      if (!accepted(up.status)) throw new Error(`upload of ${JSON.stringify(name)}: ${up.status} ${up.text}`);
    }
    expect({
      label,
      listed: (await owner.ok<CapturesPage>('list_captures', { placeId: place.id })).captures.map((c) => c.filename),
      rows: await dbNames(place.id),
    }).toEqual({ label, listed: want, rows: want });
  });
});

describe('R23 a failing token route logs no token', () => {
  const PNG_MAGIC_ONLY = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array.from({ length: 64 }, (_, i) => i)]);
  const WEBP_MAGIC_ONLY = Uint8Array.from([...Buffer.from('RIFF'), 0x40, 0, 0, 0, ...Buffer.from('WEBPVP8 '), ...Array.from({ length: 48 }, () => 7)]);

  test('R23 failing uploads and file reads log lines, and none carries a token', async () => {
    const [item] = (await owner.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Logged lh', placeId: s.bin3.id }] })).items;
    const file = (await owner.ok<{ file: FileOut }>('attach_file', { itemId: item.id, kind: 'photo', base64: PNG_B64, mimeType: 'image/png' })).file;
    const itemToken = tokenOf((await owner.ok<CaptureLinkOut>('create_capture_link', { itemId: item.id })).url);
    const placeToken = tokenOf((await owner.ok<CaptureLinkOut>('create_capture_link', { placeId: s.bin3.id })).url);
    const goneToken = tokenOf((await owner.ok<CaptureLinkOut>('create_capture_link', { itemId: s.lamp.id })).url);
    const viewToken = tokenOf((await owner.ok<ViewLinkOut>('get_view_link', { view: 'item', id: item.id })).url);
    const unknown = unknownToken('cl_');
    const bad = (bytes: Uint8Array, type: string, name: string): Photo[] => [{ bytes, type, name }];

    const { result, lines } = await logged(async () => {
      const out: number[] = [];
      out.push((await uploadInproc(itemToken, bad(PNG_MAGIC_ONLY, 'image/png', 'broken.png'))).status);
      out.push((await uploadInproc(placeToken, bad(PNG_MAGIC_ONLY, 'image/png', 'broken.png'))).status);
      out.push((await uploadInproc(itemToken, bad(WEBP_MAGIC_ONLY, 'image/webp', 'broken.webp'))).status);
      out.push((await uploadInproc(unknown, bad(PNG, 'image/png', 'ok.png'))).status);
      await owner.ok('delete_item', { itemId: s.lamp.id });
      out.push((await uploadInproc(goneToken, bad(PNG, 'image/png', 'ok.png'))).status);
      out.push((await fileInproc(viewToken, crypto.randomUUID())).status);
      await owner.ok('delete_item', { itemId: item.id });
      out.push((await fileInproc(viewToken, file.id)).status);
      return out;
    });
    const tokens = [itemToken, placeToken, goneToken, viewToken, unknown];
    expect({
      refused: result.every((st) => st >= 400),
      // The absence check proves nothing unless the failures wrote something.
      logged: lines.length > 0,
      leaked: tokens.flatMap((t) => [t, t.slice(3)]).filter((t) => lines.some((l) => l.includes(t))),
    }).toEqual({ refused: true, logged: true, leaked: [] });
  });
});

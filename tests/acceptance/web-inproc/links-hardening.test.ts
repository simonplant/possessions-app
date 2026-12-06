import { InprocAgent } from '../../support/inproc-mcp';
import { APP, bootOAuth, sessionCookie } from '../../support/oauth-inproc';
import {
  newestViewLink,
  png,
  tokenOf,
  type CaptureLinkOut,
  type CapturesPage,
  type Photo,
  type ViewLinkOut,
} from '../../support/links';
import { accepted, answer, callRoute, uploadInproc } from '../../support/links-inproc';
import { allHistory, seed, type ItemOut, type PlaceOut, type Seed } from '../../support/mcp';
import { withTestSql } from '../../support/sql';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// In process: R16 revocation is final (`DELETE /api/view-links/[id]`, plan-w6.md, Web); R17 upload
// filenames (`captures.filename` null, plan-w6.md, Schema; `list_captures` → `filename`) and undecodable
// images. R23 "no token in the log of a failing token route" is not observable in process: refused
// uploads and file reads write nothing to console, stdout, stderr or `@/lib/error-logger`.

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
  // inferred: revoking an already revoked link may answer 200 or 404; its revoked_at does not move.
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
      again: again.status < 500,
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

  // R17 // ruling: names are trimmed; whitespace-only → null; inner spaces and unicode kept.
  // A missing or empty filename is not expressible as a photo: FormData names a Blob "blob", and the
  // request's multipart parser reads a part with no or an empty `filename` as a text field, not a file.
  const CASES: Array<[string, string[], Array<string | null>]> = [
    ['blank names → null', [' ', '   ', '\t'], [null, null, null]],
    [
      'other names kept verbatim',
      ['Küche Regal 3.jpg', 'inner  spaces .png', 'IMG_0001.HEIC.png', 'ünï cødé 📷.png'],
      ['Küche Regal 3.jpg', 'inner  spaces .png', 'IMG_0001.HEIC.png', 'ünï cødé 📷.png'],
    ],
    // R17 // ruling: names are trimmed (the request parser delivers '  x ' as sent; the server trims).
    ['leading and trailing spaces trimmed', ['  lead.png', 'trail.png  '], ['lead.png', 'trail.png']],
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

describe('R17 photos per upload: 1–10 (plan-w6.md, Web)', () => {
  const many = (n: number): Photo[] => Array.from({ length: n }, (_, i) => ({ bytes: PNG, type: 'image/png', name: `n${i}.png` }));
  const counts = (itemId: string, placeId: string) =>
    withTestSql(async (sql) => {
      const [r] = await sql<{ files: number; captures: number }[]>`
        select (select count(*)::int from item_files where item_id = ${itemId}) as files,
               (select count(*)::int from captures where place_id = ${placeId}) as captures`;
      return { ...r, changes: (await allHistory(owner)).length };
    });
  const targets = async (tag: string) => {
    const [item] = (await owner.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: `Count ${tag} lh`, placeId: s.bin3.id }] })).items;
    const place = (await owner.ok<{ place: PlaceOut }>('create_place', { kind: 'container', name: `Count box ${tag} lh`, parentId: s.garage.id })).place;
    return {
      item,
      place,
      itemToken: tokenOf((await owner.ok<CaptureLinkOut>('create_capture_link', { itemId: item.id })).url),
      placeToken: tokenOf((await owner.ok<CaptureLinkOut>('create_capture_link', { placeId: place.id })).url),
    };
  };

  // inferred: the refusal names `photo` in `field`.
  test('R17 11 photo fields → 400 INVALID_INPUT naming photo to item and place links; nothing written', async () => {
    const t = await targets('11');
    const before = await counts(t.item.id, t.place.id);
    const refusals = [await uploadInproc(t.itemToken, many(11)), await uploadInproc(t.placeToken, many(11))];
    expect({
      refusals: refusals.map((r) => [r.status, r.body.code, r.body.field]),
      after: await counts(t.item.id, t.place.id),
    }).toEqual({ refusals: Array(2).fill([400, 'INVALID_INPUT', 'photo']), after: before });
  }, 60_000);

  test('R17 10 photo fields → 201, 10 written to item and place links, one change each', async () => {
    const t = await targets('10');
    const before = await counts(t.item.id, t.place.id);
    const ups = [await uploadInproc(t.itemToken, many(10)), await uploadInproc(t.placeToken, many(10))];
    expect({
      ups: ups.map((r) => [r.status, (r.body.data as { uploaded?: number } | undefined)?.uploaded]),
      after: await counts(t.item.id, t.place.id),
    }).toEqual({
      ups: Array(2).fill([201, 10]),
      after: { files: before.files + 10, captures: before.captures + 10, changes: before.changes + 2 },
    });
  }, 60_000);
});

describe('R17 an image that passes the magic-byte check but does not decode', () => {
  const PNG_MAGIC_ONLY = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array.from({ length: 64 }, (_, i) => i)]);
  const WEBP_MAGIC_ONLY = Uint8Array.from([...Buffer.from('RIFF'), 0x40, 0, 0, 0, ...Buffer.from('WEBPVP8 '), ...Array.from({ length: 48 }, () => 7)]);
  const counts = (itemId: string, placeId: string) =>
    withTestSql(async (sql) => {
      const [r] = await sql<{ files: number; captures: number }[]>`
        select (select count(*)::int from item_files where item_id = ${itemId}) as files,
               (select count(*)::int from captures where place_id = ${placeId}) as captures`;
      return r;
    });

  // inferred: an undecodable image is refused 400 INVALID_INPUT, like any other bad photo.
  test('R17 png and webp headers over junk → 400 INVALID_INPUT to item and place links; nothing written', async () => {
    const [item] = (await owner.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Junk target lh', placeId: s.bin3.id }] })).items;
    const place = (await owner.ok<{ place: PlaceOut }>('create_place', { kind: 'container', name: 'Junk box lh', parentId: s.garage.id })).place;
    const itemToken = tokenOf((await owner.ok<CaptureLinkOut>('create_capture_link', { itemId: item.id })).url);
    const placeToken = tokenOf((await owner.ok<CaptureLinkOut>('create_capture_link', { placeId: place.id })).url);
    const bad = (bytes: Uint8Array, type: string, name: string): Photo[] => [{ bytes, type, name }];
    const refusals = [
      await uploadInproc(itemToken, bad(PNG_MAGIC_ONLY, 'image/png', 'broken.png')),
      await uploadInproc(placeToken, bad(PNG_MAGIC_ONLY, 'image/png', 'broken.png')),
      await uploadInproc(itemToken, bad(WEBP_MAGIC_ONLY, 'image/webp', 'broken.webp')),
      await uploadInproc(placeToken, bad(WEBP_MAGIC_ONLY, 'image/webp', 'broken.webp')),
    ];
    const after = await counts(item.id, place.id);
    const control = accepted((await uploadInproc(placeToken, [{ bytes: PNG, type: 'image/png', name: 'ok.png' }])).status);
    expect({ refusals: refusals.map((r) => [r.status, r.body.code]), after, control }).toEqual({
      refusals: Array(4).fill([400, 'INVALID_INPUT']),
      after: { files: 0, captures: 0 },
      control: true,
    });
  });
});

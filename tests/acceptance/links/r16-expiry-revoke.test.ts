import { Session } from '../../support/client';
import { Agent, PNG_B64, seed, type FileOut, type Seed } from '../../support/mcp';
import {
  expireViewLink,
  newestViewLink,
  tokenOf,
  unknownToken,
  viewLinkRows,
  type ViewLinkOut,
} from '../../support/links';
import { FOREIGN_ORIGINS, appOrigin, escapeHtml, page, rowOf, userIdOf } from '../../support/web';

// R16 expiry / revoke and R13 Settings → View links (plan-w6.md, Web; Tests: R16 expiry / revoke, R13):
// an expired (row edited), revoked-one or revoked-all link → 404 with the same body as an unknown token,
// page and file route alike; a revoked link never revives. Settings lists active links (view, target,
// created by, expires); `DELETE /api/view-links/[id]` revokes one, `DELETE /api/view-links` all; a
// foreign Origin → 403 (R13 CSRF rule).

let owner: Session;
let ownerId: string;
let a: Agent;
let s: Seed;
let photo: FileOut;

beforeAll(async () => {
  owner = await Session.newUser();
  ownerId = (await userIdOf(owner.email)) as string;
  a = await Agent.connect(owner);
  s = await seed(a, ' r16x');
  photo = (
    await a.ok<{ file: FileOut }>('attach_file', {
      itemId: s.drill.id,
      kind: 'photo',
      base64: PNG_B64,
      mimeType: 'image/png',
    })
  ).file;
}, 60_000);
afterAll(async () => {
  await a?.close();
});

type Made = { token: string; id: string; url: string };
/** A link and its row id (the user's newest view_links row, read right after the call). */
async function make(agent: Agent, userId: string, args: Record<string, unknown>): Promise<Made> {
  const out = await agent.ok<ViewLinkOut>('get_view_link', args);
  return { token: tokenOf(out.url), url: out.url, id: (await newestViewLink(userId)).id };
}
const itemLink = () => make(a, ownerId, { view: 'item', id: s.drill.id });

/** What an anonymous visitor gets from the page and the file route. */
async function visit(token: string) {
  const v = new Session();
  const p = await page(v, `/v/${token}`);
  const f = await v.fetch(`/api/v/${token}/files/${photo.id}`);
  return { page: p.status, pageText: p.text, file: f.status, fileBody: await f.text() };
}

async function expectGoneLikeUnknown(label: string, token: string) {
  const gone = await visit(token);
  const unknown = await visit(unknownToken('vl_'));
  expect({ label, page: gone.page, file: gone.file, samePage: gone.pageText === unknown.pageText, sameFile: gone.fileBody === unknown.fileBody }).toEqual({
    label,
    page: 404,
    file: 404,
    samePage: true,
    sameFile: true,
  });
  expect({ label, unknownPage: unknown.page, unknownFile: unknown.file }).toEqual({ label, unknownPage: 404, unknownFile: 404 });
}

const revokeOne = (s: Session, id: string, origin: string | null = appOrigin()) =>
  s.fetch(`/api/view-links/${id}`, { method: 'DELETE', headers: origin === null ? {} : { origin } });
const revokeAll = (s: Session, origin: string | null = appOrigin()) =>
  s.fetch('/api/view-links', { method: 'DELETE', headers: origin === null ? {} : { origin } });

describe('R16 expiry and revocation → the unknown-token 404', () => {
  test('R16 expired (expires_at edited into the past): 200 before, 404 after, identical to an unknown token', async () => {
    const l = await itemLink();
    expect(await visit(l.token)).toMatchObject({ page: 200, file: 200 });
    await expireViewLink(l.id);
    await expectGoneLikeUnknown('expired', l.token);
  });

  test('R16 revoke one: that link 404s; the user’s other link still works', async () => {
    const one = await itemLink();
    const other = await itemLink();
    const res = await revokeOne(owner, one.id);
    await res.arrayBuffer();
    expect(res.status).toBe(200);
    await expectGoneLikeUnknown('revoked one', one.token);
    expect(await visit(other.token)).toMatchObject({ page: 200, file: 200 });
  });

  test('R16 revoke all: every link of the user 404s; another user’s link still works', async () => {
    const one = await itemLink();
    const two = await make(a, ownerId, { view: 'activity' });
    const stranger = await Session.newUser();
    const sa = await Agent.connect(stranger);
    const theirs = await make(sa, (await userIdOf(stranger.email)) as string, { view: 'activity' });
    await sa.close();
    const res = await revokeAll(owner);
    await res.arrayBuffer();
    expect(res.status).toBe(200);
    await expectGoneLikeUnknown('revoked all: item', one.token);
    await expectGoneLikeUnknown('revoked all: activity', two.token);
    expect((await visit(theirs.token)).page).toBe(200);
  });

  test('R16 a revoked link never revives: new links after revoke-all work, the old one stays 404', async () => {
    const old = await itemLink();
    await (await revokeAll(owner)).arrayBuffer();
    const fresh = await itemLink();
    expect({ fresh: (await visit(fresh.token)).page, old: (await visit(old.token)).page }).toEqual({ fresh: 200, old: 404 });
  });

  test('R16 R2 revoking another user’s link id → 404; the link still works', async () => {
    const l = await itemLink();
    const intruder = await Session.newUser();
    const res = await revokeOne(intruder, l.id);
    await res.arrayBuffer();
    expect({ status: res.status, still: (await visit(l.token)).page }).toEqual({ status: 404, still: 200 });
  });

  test('R13 revoke routes need a session: signed out → 401; the link still works', async () => {
    const l = await itemLink();
    const one = await revokeOne(new Session(), l.id);
    const all = await revokeAll(new Session());
    await one.arrayBuffer();
    await all.arrayBuffer();
    expect({ one: one.status, all: all.status, still: (await visit(l.token)).page }).toEqual({ one: 401, all: 401, still: 200 });
  });

  test.each(FOREIGN_ORIGINS)('R13 CSRF: revoke one and revoke all from Origin %s → 403; the link still works', async (origin) => {
    const l = await itemLink();
    const one = await revokeOne(owner, l.id, origin);
    const all = await revokeAll(owner, origin);
    await one.arrayBuffer();
    await all.arrayBuffer();
    const row = (await viewLinkRows(ownerId)).find((r) => r.id === l.id);
    expect({ one: one.status, all: all.status, revokedAt: row?.revoked_at ?? null, still: (await visit(l.token)).page }).toEqual({
      one: 403,
      all: 403,
      revokedAt: null,
      still: 200,
    });
  });
});

describe('R13 Settings → View links', () => {
  test('R13 lists the active links with view, target and creator; revoked and expired ones leave the list', async () => {
    const user = await Session.newUser();
    const userId = (await userIdOf(user.email)) as string;
    const agent = await Agent.connect(user);
    const w = await seed(agent, ' r13v');
    const place = await make(agent, userId, { view: 'place', id: w.garage.id });
    await make(agent, userId, { view: 'search', query: 'needle-r13v' });
    const expired = await make(agent, userId, { view: 'item', id: w.lamp.id });
    const creator = (await viewLinkRows(userId)).find((r) => r.id === place.id)?.client_name ?? '';
    await agent.close();
    await expireViewLink(expired.id);

    const before = await page(user, '/settings');
    // inferred: each link is one row (li/tr/article) holding its view, its target and its creator.
    const placeRow = rowOf(before.html, 'Garage') ?? '';
    const searchRow = rowOf(before.html, 'needle-r13v') ?? '';
    expect({
      status: before.status,
      place: /place/i.test(placeRow),
      placeCreator: creator.length > 0 && placeRow.includes(escapeHtml(creator)),
      search: /search/i.test(searchRow),
      expiredListed: before.text.includes('Lamp r13v'),
    }).toEqual({ status: 200, place: true, placeCreator: true, search: true, expiredListed: false });

    await (await revokeOne(user, place.id)).arrayBuffer();
    const afterOne = await page(user, '/settings');
    expect({ place: rowOf(afterOne.html, 'Garage') !== undefined, search: afterOne.text.includes('needle-r13v') }).toEqual({
      place: false,
      search: true,
    });

    await (await revokeAll(user)).arrayBuffer();
    const afterAll = await page(user, '/settings');
    expect({ status: afterAll.status, search: afterAll.text.includes('needle-r13v') }).toEqual({ status: 200, search: false });
  });

  test("R13 R2 Settings never lists another user's links", async () => {
    const user = await Session.newUser();
    const ua = await Agent.connect(user);
    await make(ua, (await userIdOf(user.email)) as string, { view: 'search', query: 'own-needle-r13v' });
    await ua.close();
    const other = await Session.newUser();
    const oa = await Agent.connect(other);
    await make(oa, (await userIdOf(other.email)) as string, { view: 'search', query: 'stranger-needle-r13v' });
    await oa.close();
    const p = await page(user, '/settings');
    expect({ status: p.status, own: p.text.includes('own-needle-r13v'), stranger: p.text.includes('stranger-needle-r13v') }).toEqual({
      status: 200,
      own: true,
      stranger: false,
    });
  });
});

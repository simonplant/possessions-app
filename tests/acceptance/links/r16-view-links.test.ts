import { Session } from '../../support/client';
import {
  Agent,
  PDF_B64,
  PNG_B64,
  allHistory,
  appUrl,
  seed,
  type ChangeOut,
  type FileOut,
  type Seed,
} from '../../support/mcp';
import {
  VIEW_TOKEN,
  VIEW_TTL_DEFAULT,
  expiresAfter,
  tokenOf,
  viewLinkRows,
  type ViewLinkOut,
} from '../../support/links';
import { appNav, escapeHtml, hasPath, hrefs, page, userIdOf } from '../../support/web';

// R16 (plan-w6.md, Tests: R16 link, view, files, bound): get_view_link returns `<APP_URL>/v/<token>`
// expiring after VIEW_LINK_TTL_SECONDS (86 400 by default; the e2e server sets none); the anonymous view
// is read-only, one view, one user; `/api/v/<token>/files/<fileId>` serves only that view's files; every
// non-GET is 405. Visitors are never-signed-in sessions, each from its own address.

let alice: Session;
let bob: Session;
let a: Agent;
let b: Agent;
let s: Seed;
let sb: Seed;
let aliceId: string;
let photo: FileOut;
let receipt: FileOut;
let lampPhoto: FileOut;
let bobPhoto: FileOut;
let drillChange: ChangeOut;

const PNG = Buffer.from(PNG_B64, 'base64');
const BOB_NAMES = ['Drill r16b', 'Lamp r16b', 'Home r16b', 'Cabin r16b'];

const attach = async (agent: Agent, itemId: string, kind: string, base64: string, mimeType: string) =>
  (await agent.ok<{ file: FileOut }>('attach_file', { itemId, kind, base64, mimeType })).file;

beforeAll(async () => {
  alice = await Session.newUser();
  bob = await Session.newUser();
  aliceId = (await userIdOf(alice.email)) as string;
  a = await Agent.connect(alice);
  b = await Agent.connect(bob);
  s = await seed(a, ' r16a');
  sb = await seed(b, ' r16b');
  await a.ok('update_item', { itemId: s.drill.id, description: 'Brushless r16a' });
  photo = await attach(a, s.drill.id, 'photo', PNG_B64, 'image/png');
  receipt = await attach(a, s.drill.id, 'receipt', PDF_B64, 'application/pdf');
  lampPhoto = await attach(a, s.lamp.id, 'photo', PNG_B64, 'image/png');
  bobPhoto = await attach(b, sb.drill.id, 'photo', PNG_B64, 'image/png');
  [drillChange] = (await allHistory(a, { itemId: s.drill.id })).slice(0, 1);
}, 120_000);
afterAll(async () => {
  await a?.close();
  await b?.close();
});

type Link = ViewLinkOut & { token: string; t0: number };
async function viewLink(agent: Agent, args: Record<string, unknown>): Promise<Link> {
  const t0 = Date.now();
  const out = await agent.ok<ViewLinkOut>('get_view_link', args);
  return { ...out, token: tokenOf(out.url), t0 };
}

const fileUrl = (token: string, fileId: string, thumb = false) =>
  `/api/v/${token}/files/${fileId}${thumb ? '?thumbnail=1' : ''}`;

/** Read-only chrome (plan-w6.md, Web): no forms, no nav, no undo; a read-only banner and an owner sign-in link. */
// inferred: "no forms" means no <form>, <input>, <textarea> or <select>; the sign-in link goes to /auth/signin.
function chrome(html: string, text: string) {
  return {
    form: /<(form|input|textarea|select)\b/i.test(html),
    nav: appNav(html) !== undefined,
    undo: /\bundo\b/i.test(text),
    readOnlyBanner: /read-only/i.test(text),
    signIn: hrefs(html).some((h) => new URL(h, appUrl()).pathname === '/auth/signin'),
    ownerFileRoute: html.includes('/api/files/'),
    bob: BOB_NAMES.filter((n) => text.includes(n)),
  };
}
const CHROME = { form: false, nav: false, undo: false, readOnlyBanner: true, signIn: true, ownerFileRoute: false, bob: [] };

describe('R16 get_view_link', () => {
  const VIEWS: Array<[string, () => Record<string, unknown>]> = [
    ['place', () => ({ view: 'place', id: s.bin3.id })],
    ['item', () => ({ view: 'item', id: s.drill.id })],
    ['search', () => ({ view: 'search', query: 'Drill r16a' })],
    ['activity', () => ({ view: 'activity' })],
  ];

  test.each(VIEWS)('R16 %s → <APP_URL>/v/<vl_ token>, the view, expiresAt = now + 86 400 s (±5 s)', async (view, args) => {
    const l = await viewLink(a, args());
    expect({
      view: l.view,
      prefix: l.url.startsWith(`${appUrl()}/v/`),
      path: new URL(l.url).pathname === `/v/${l.token}`,
      token: VIEW_TOKEN.test(l.token),
      expires: expiresAfter(l.expiresAt, l.t0, VIEW_TTL_DEFAULT),
    }).toEqual({ view, prefix: true, path: true, token: true, expires: true });
  });

  test('R16 each call issues its own link', async () => {
    const one = await viewLink(a, { view: 'activity' });
    const two = await viewLink(a, { view: 'activity' });
    expect(one.token).not.toBe(two.token);
  });

  const ERRORS: Array<[string, () => Record<string, unknown>, string]> = [
    ['place without id', () => ({ view: 'place' }), 'INVALID_INPUT'],
    ['item without id', () => ({ view: 'item' }), 'INVALID_INPUT'],
    ['search without query', () => ({ view: 'search' }), 'INVALID_INPUT'],
    ['an unknown view', () => ({ view: 'settings' }), 'INVALID_INPUT'],
    ['no view', () => ({ id: s.bin3.id }), 'INVALID_INPUT'],
    ["item id of another user", () => ({ view: 'item', id: sb.drill.id }), 'NOT_FOUND'],
    ["place id of another user", () => ({ view: 'place', id: sb.bin3.id }), 'NOT_FOUND'],
    ['an unknown item id', () => ({ view: 'item', id: crypto.randomUUID() }), 'NOT_FOUND'],
    ['an unknown place id', () => ({ view: 'place', id: crypto.randomUUID() }), 'NOT_FOUND'],
  ];
  test.each(ERRORS)('R16 R2 R9 %s → the row’s code; no link row written', async (label, args, code) => {
    const before = (await viewLinkRows(aliceId)).length;
    const e = await a.err('get_view_link', args());
    expect({ label, code: e.code, rows: (await viewLinkRows(aliceId)).length }).toEqual({ label, code, rows: before });
  });

  test('R16 R2 a deleted item → NOT_FOUND', async () => {
    const { items } = await a.ok<{ items: Array<{ id: string }> }>('add_items', { items: [{ name: 'Gone r16a' }] });
    await a.ok('delete_item', { itemId: items[0].id });
    expect((await a.err('get_view_link', { view: 'item', id: items[0].id })).code).toBe('NOT_FOUND');
  });
});

describe('R16 the anonymous view', () => {
  test('R16 place: 200, breadcrumb path, its items with token-scoped photos; read-only chrome', async () => {
    const l = await viewLink(a, { view: 'place', id: s.bin3.id });
    const p = await page(new Session(), `/v/${l.token}`);
    expect({
      status: p.status,
      item: p.text.includes('Drill r16a'),
      path: hasPath(p.text, 'Home r16a › Garage › Bin 3'),
      photo: p.html.includes(fileUrl(l.token, photo.id)),
      lamp: p.text.includes('Lamp r16a'),
      ...chrome(p.html, p.text),
    }).toEqual({ status: 200, item: true, path: true, photo: true, lamp: false, ...CHROME });
  });

  test('R16 place: a location lists its child places', async () => {
    const l = await viewLink(a, { view: 'place', id: s.home.id });
    const p = await page(new Session(), `/v/${l.token}`);
    expect({
      status: p.status,
      home: p.text.includes('Home r16a'),
      garage: p.text.includes('Garage'),
      office: p.text.includes('Office'),
      cabin: p.text.includes('Cabin r16a'),
      ...chrome(p.html, p.text),
    }).toEqual({ status: 200, home: true, garage: true, office: true, cabin: false, ...CHROME });
  });

  test('R16 item: 200, details, photo and document through the token route, history', async () => {
    const l = await viewLink(a, { view: 'item', id: s.drill.id });
    const p = await page(new Session(), `/v/${l.token}`);
    expect({
      status: p.status,
      name: p.text.includes('Drill r16a'),
      description: p.text.includes('Brushless r16a'),
      category: p.text.includes('Tools'),
      path: hasPath(p.text, 'Home r16a › Garage › Bin 3'),
      photo: p.html.includes(fileUrl(l.token, photo.id)),
      document: p.html.includes(fileUrl(l.token, receipt.id)),
      history: p.html.includes(escapeHtml(String(drillChange.summary))),
      lamp: p.text.includes('Lamp r16a'),
      ...chrome(p.html, p.text),
    }).toEqual({
      status: 200,
      name: true,
      description: true,
      category: true,
      path: true,
      photo: true,
      document: true,
      history: true,
      lamp: false,
      ...CHROME,
    });
  });

  test('R16 search: names and paths of the matches only; no file URLs', async () => {
    const l = await viewLink(a, { view: 'search', query: 'Drill' });
    const p = await page(new Session(), `/v/${l.token}`);
    expect({
      status: p.status,
      drill: p.text.includes('Drill r16a'),
      path: hasPath(p.text, 'Home r16a › Garage › Bin 3'),
      lamp: p.text.includes('Lamp r16a'),
      files: /\/files\//.test(p.html),
      ...chrome(p.html, p.text),
    }).toEqual({ status: 200, drill: true, path: true, lamp: false, files: false, ...CHROME });
  });

  test('R16 activity: the changes, no undo, no file URLs', async () => {
    const l = await viewLink(a, { view: 'activity' });
    const [newest] = await allHistory(a);
    const p = await page(new Session(), `/v/${l.token}`);
    expect({
      status: p.status,
      newest: p.html.includes(escapeHtml(String(newest.summary))),
      files: /\/files\//.test(p.html),
      ...chrome(p.html, p.text),
    }).toEqual({ status: 200, newest: true, files: false, ...CHROME });
  });
});

describe('R16 bound to one user and one view', () => {
  test("R16 bob's place link shows bob's place, never alice's", async () => {
    const l = await viewLink(b, { view: 'place', id: sb.bin3.id });
    const p = await page(new Session(), `/v/${l.token}`);
    expect({ status: p.status, bob: p.text.includes('Drill r16b'), alice: p.text.includes('r16a') }).toEqual({
      status: 200,
      bob: true,
      alice: false,
    });
  });

  // inferred: the page reads nothing but the token, so query parameters naming another view or id are ignored.
  test.each([
    ['?view=activity', () => '?view=activity'],
    ['?view=search&query=Lamp', () => '?view=search&query=Lamp'],
    ['?id=<office>', () => `?id=${s.office.id}`],
    ['?view=place&id=<bob bin>', () => `?view=place&id=${sb.bin3.id}`],
  ])('R16 the place link with %s still shows Bin 3 only', async (_label, q) => {
    const l = await viewLink(a, { view: 'place', id: s.bin3.id });
    const p = await page(new Session(), `/v/${l.token}${q()}`);
    expect({
      status: p.status,
      drill: p.text.includes('Drill r16a'),
      lamp: p.text.includes('Lamp r16a'),
      bob: p.text.includes('r16b'),
    }).toEqual({ status: 200, drill: true, lamp: false, bob: false });
  });

  // inferred: /v/<token> has no sub-pages.
  test('R16 /v/<token>/activity → 404', async () => {
    const l = await viewLink(a, { view: 'place', id: s.bin3.id });
    expect((await page(new Session(), `/v/${l.token}`)).status).toBe(200);
    expect((await page(new Session(), `/v/${l.token}/activity`)).status).toBe(404);
  });
});

describe('R16 writes are never possible: every non-GET → 405', () => {
  test.each(['POST', 'PUT', 'PATCH', 'DELETE'])('R16 %s to /v/<token> and /api/v/<token>/files/<id> → 405', async (method) => {
    const l = await viewLink(a, { view: 'item', id: s.drill.id });
    const visitor = new Session();
    const view = await visitor.fetch(`/v/${l.token}`, { method, headers: { origin: appUrl() } });
    const file = await visitor.fetch(fileUrl(l.token, photo.id), { method, headers: { origin: appUrl() } });
    await view.arrayBuffer();
    await file.arrayBuffer();
    const after = await visitor.fetch(fileUrl(l.token, photo.id));
    await after.arrayBuffer();
    const item = await a.ok<{ photos: FileOut[] }>('get_item', { itemId: s.drill.id });
    expect({
      method,
      view: view.status,
      file: file.status,
      stillServed: after.status,
      photoKept: item.photos.some((f) => f.id === photo.id),
    }).toEqual({ method, view: 405, file: 405, stillServed: 200, photoKept: true });
  });
});

describe('R16 token-scoped files', () => {
  const get = async (token: string, fileId: string, thumb = false) => {
    const res = await new Session().fetch(fileUrl(token, fileId, thumb));
    return { status: res.status, type: res.headers.get('content-type') ?? '', body: Buffer.from(await res.arrayBuffer()) };
  };

  test("R16 item view: its photo (bytes), its thumbnail (webp) and its document → 200", async () => {
    const l = await viewLink(a, { view: 'item', id: s.drill.id });
    const full = await get(l.token, photo.id);
    const thumb = await get(l.token, photo.id, true);
    const doc = await get(l.token, receipt.id);
    expect({
      full: full.status,
      bytes: full.body.equals(PNG),
      thumb: thumb.status,
      thumbType: thumb.type.startsWith('image/webp'),
      doc: doc.status,
      docBytes: doc.body.equals(Buffer.from(PDF_B64, 'base64')),
    }).toEqual({ full: 200, bytes: true, thumb: 200, thumbType: true, doc: 200, docBytes: true });
  });

  test("R16 item view: another item's photo, another user's photo, an unknown id → 404", async () => {
    const l = await viewLink(a, { view: 'item', id: s.drill.id });
    expect({
      control: (await get(l.token, photo.id)).status,
      otherItem: (await get(l.token, lampPhoto.id)).status,
      otherUser: (await get(l.token, bobPhoto.id)).status,
      unknown: (await get(l.token, crypto.randomUUID())).status,
    }).toEqual({ control: 200, otherItem: 404, otherUser: 404, unknown: 404 });
  });

  test('R16 place view: files of items anywhere under the place → 200; outside it → 404', async () => {
    const home = await viewLink(a, { view: 'place', id: s.home.id });
    const cabin = await viewLink(a, { view: 'place', id: s.cabin.id });
    expect({
      homeDrill: (await get(home.token, photo.id)).status,
      homeLamp: (await get(home.token, lampPhoto.id)).status,
      homeBob: (await get(home.token, bobPhoto.id)).status,
      cabinDrill: (await get(cabin.token, photo.id)).status,
    }).toEqual({ homeDrill: 200, homeLamp: 200, homeBob: 404, cabinDrill: 404 });
  });

  test('R16 search and activity views serve no file', async () => {
    const item = await viewLink(a, { view: 'item', id: s.drill.id });
    const search = await viewLink(a, { view: 'search', query: 'Drill' });
    const activity = await viewLink(a, { view: 'activity' });
    expect({
      control: (await get(item.token, photo.id)).status,
      search: (await get(search.token, photo.id)).status,
      activity: (await get(activity.token, photo.id)).status,
    }).toEqual({ control: 200, search: 404, activity: 404 });
  });

  test('R16 every refusal is the same 404 body', async () => {
    const l = await viewLink(a, { view: 'item', id: s.drill.id });
    const control = (await get(l.token, photo.id)).status;
    const bodies = [
      await get(l.token, lampPhoto.id),
      await get(l.token, bobPhoto.id),
      await get(l.token, crypto.randomUUID()),
    ].map((r) => ({ status: r.status, body: r.body.toString('utf8') }));
    expect({ control, statuses: bodies.map((x) => x.status), distinct: new Set(bodies.map((x) => x.body)).size }).toEqual({
      control: 200,
      statuses: [404, 404, 404],
      distinct: 1,
    });
  });
});

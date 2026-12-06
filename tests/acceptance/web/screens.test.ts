import { Session } from '../../support/client';
import {
  Agent,
  PDF_B64,
  PNG_B64,
  allHistory,
  seed,
  type FileOut,
  type ItemDetail,
  type ItemOut,
  type PlaceOut,
  type PlaceTreeOut,
  type Seed,
} from '../../support/mcp';
import { connected } from '../../support/oauth';
import { withTestSql } from '../../support/sql';
import { appNav, hasPath, hrefs, itemLinks, linksTo, page, pathOf } from '../../support/web';

// plan-w5.md, Screens (R13): each screen renders for its owner from the domain, with the content the
// screens table names. Data comes from MCP (agent) and the web JSON routes (user).

let owner: Session;
let agent: Agent;
let s: Seed;
let photo: FileOut;
let receipt: FileOut;
let tree: PlaceTreeOut;

const T = ' scr';
const url = {
  home: () => `/locations/${s.home.id}`,
  garage: () => `/locations/${s.home.id}/areas/${s.garage.id}`,
  office: () => `/locations/${s.home.id}/areas/${s.office.id}`,
  bin3: () => `/containers/${s.bin3.id}`,
  cabin: () => `/locations/${s.cabin.id}`,
};

beforeAll(async () => {
  owner = await Session.newUser();
  agent = await Agent.connect(owner);
  s = await seed(agent, T);
  await agent.ok('add_items', {
    items: [
      { name: 'Socket set scr', placeId: s.bin3.id, category: 'Tools' },
      { name: 'Level scr', placeId: s.bin3.id, category: 'Tools' },
    ],
  });
  await agent.ok('update_item', { itemId: s.drill.id, description: 'Brushless 18V scr', quantity: 7 });
  await agent.ok('set_item_state', { itemId: s.drill.id, state: 'LOANED', counterparty: 'Sam' });
  photo = (
    await agent.ok<{ file: FileOut }>('attach_file', {
      itemId: s.drill.id,
      kind: 'photo',
      base64: PNG_B64,
      mimeType: 'image/png',
    })
  ).file;
  receipt = (
    await agent.ok<{ file: FileOut }>('attach_file', {
      itemId: s.drill.id,
      kind: 'receipt',
      base64: PDF_B64,
      mimeType: 'application/pdf',
    })
  ).file;
  // A web write, so the item's history holds a user change too.
  const patch = await owner.json(`/api/items/${s.lamp.id}`, 'PATCH', { description: 'Brass desk lamp scr' });
  if (patch.status !== 200) throw new Error(`PATCH ${patch.status}: ${await patch.text()}`);
  tree = (await agent.ok<{ places: PlaceTreeOut }>('list_places', {})).places;
}, 60_000);
afterAll(async () => {
  await agent?.close();
});

const flat = (t: PlaceTreeOut): PlaceTreeOut => t.flatMap((p) => [p, ...flat(p.children)]);

describe('R13 Inventory screen /', () => {
  test('R13 200; places tree names and links every place with its item count', async () => {
    const p = await page(owner, '/');
    expect(p.status).toBe(200);
    for (const [name, path] of [
      [s.home.name, url.home()],
      [s.garage.name, url.garage()],
      [s.office.name, url.office()],
      [s.bin3.name, url.bin3()],
      [s.cabin.name, url.cabin()],
    ]) {
      expect({ name, named: p.text.includes(name), linked: linksTo(p.html, path) }).toEqual({
        name,
        named: true,
        linked: true,
      });
    }
    // inferred: a place's item count is rendered right after its name (within the next 40 characters).
    for (const place of flat(tree)) {
      const at = p.text.indexOf(place.name);
      const window = p.text.slice(at + place.name.length, at + place.name.length + 40);
      expect({ place: place.name, count: new RegExp(`\\b${place.itemCount}\\b`).test(window) }).toEqual({
        place: place.name,
        count: true,
      });
    }
  });

  test('R13 the photo grid links each item, shows its name, path and thumbnail URL', async () => {
    const p = await page(owner, '/');
    const items = (await agent.ok<{ items: ItemOut[] }>('search_items', { limit: 100 })).items;
    expect(items.length).toBe(4);
    for (const i of items) {
      expect({
        item: i.name,
        linked: itemLinks(p.html).has(i.id),
        named: p.text.includes(i.name),
        path: hasPath(p.text, i.path),
      }).toEqual({ item: i.name, linked: true, named: true, path: true });
    }
    expect(hrefs(p.html).concat(srcs(p.html)).map(pathOf)).toContain(`/api/files/${photo.id}?thumbnail=1`);
  });

  test('R13 the grid holds the 60 most recent items', async () => {
    const u = await Session.newUser();
    const a = await Agent.connect(u);
    const names = Array.from({ length: 61 }, (_, i) => `Grid ${String(i).padStart(3, '0')}`);
    const ids: string[] = [];
    for (const chunk of [names.slice(0, 1), names.slice(1, 31), names.slice(31)]) {
      const r = await a.ok<{ items: ItemOut[] }>('add_items', { items: chunk.map((name) => ({ name })) });
      ids.push(...r.items.map((i) => i.id));
    }
    await a.close();
    const p = await page(u, '/');
    expect(p.status).toBe(200);
    const shown = itemLinks(p.html);
    // The first call's single item is the oldest; the other 60 are the most recent.
    expect({ oldest: shown.has(ids[0]), recent: ids.slice(1).filter((id) => shown.has(id)).length }).toEqual({
      oldest: false,
      recent: 60,
    });
  });

  test('R13 the search box is a GET form with field q', async () => {
    const p = await page(owner, '/');
    // inferred: the search box is a `<form>` with method get (or none) holding an input named q.
    const form = [...p.html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/gi)]
      .map((m) => m[0])
      .find((f) => /<input\b[^>]*\bname="q"/i.test(f));
    expect(form).toBeDefined();
    expect(/<form\b[^>]*method="post"/i.test(form ?? '')).toBe(false);
  });
});

const srcs = (html: string) => [...html.matchAll(/\bsrc\s*=\s*"([^"]*)"/gi)].map((m) => m[1].replace(/&amp;/g, '&'));

describe('R13 place screens', () => {
  type Want = { path: () => string; place: () => PlaceOut; crumbs: () => string[] };
  const rows: Array<[string, Want]> = [
    ['location', { path: url.home, place: () => s.home, crumbs: () => [] }],
    ['area', { path: url.garage, place: () => s.garage, crumbs: () => [url.home()] }],
    ['container', { path: url.bin3, place: () => s.bin3, crumbs: () => [url.home(), url.garage()] }],
  ];

  test.each(rows)(
    'R13 %s: 200, breadcrumb, child places and the items of get_place',
    async (kind, w) => {
      const p = await page(owner, w.path());
      const got = await agent.ok<{ place: PlaceOut; children: PlaceOut[]; items: ItemOut[] }>('get_place', {
        placeId: w.place().id,
      });
      expect({ kind, status: p.status, named: p.text.includes(w.place().name) }).toEqual({
        kind,
        status: 200,
        named: true,
      });
      // inferred: breadcrumb entries for ancestors are links to their place URLs.
      for (const c of w.crumbs()) expect({ kind, crumb: c, linked: linksTo(p.html, c) }).toEqual({ kind, crumb: c, linked: true });
      for (const c of got.children) {
        expect({ kind, child: c.name, linked: linksTo(p.html, pathOf(c.webUrl)) }).toEqual({
          kind,
          child: c.name,
          linked: true,
        });
      }
      expect(got.items.length + got.children.length).toBeGreaterThan(0);
      const shown = itemLinks(p.html);
      for (const i of got.items) expect({ kind, item: i.name, linked: shown.has(i.id) }).toEqual({ kind, item: i.name, linked: true });
    }
  );

  test('R13 a place screen does not list items placed elsewhere', async () => {
    const p = await page(owner, url.bin3());
    expect(p.status).toBe(200);
    expect({ drill: itemLinks(p.html).has(s.drill.id), lamp: itemLinks(p.html).has(s.lamp.id) }).toEqual({
      drill: true,
      lamp: false,
    });
  });
});

describe('R13 Item screen', () => {
  test('R13 200; name, category, description, value, quantity, state, path', async () => {
    const p = await page(owner, `/items/${s.drill.id}`);
    expect(p.status).toBe(200);
    const item = await agent.ok<ItemDetail>('get_item', { itemId: s.drill.id });
    expect({
      name: p.text.includes(item.name),
      category: p.text.includes('Tools'),
      description: p.text.includes('Brushless 18V scr'),
      value: /\b120\b/.test(p.text),
      quantity: /\b7\b/.test(p.text),
      // inferred: the state is shown as its name, in any case.
      state: /loaned/i.test(p.text),
      path: hasPath(p.text, item.path),
    }).toEqual({
      name: true,
      category: true,
      description: true,
      value: true,
      quantity: true,
      state: true,
      path: true,
    });
  });

  test('R13 photos: thumbnail linked to the full file; documents link to /api/files/:id', async () => {
    const p = await page(owner, `/items/${s.drill.id}`);
    const all = hrefs(p.html).concat(srcs(p.html)).map(pathOf);
    expect({
      thumbnail: all.includes(`/api/files/${photo.id}?thumbnail=1`),
      full: hrefs(p.html).map(pathOf).includes(`/api/files/${photo.id}`),
      document: hrefs(p.html).map(pathOf).includes(`/api/files/${receipt.id}`),
    }).toEqual({ thumbnail: true, full: true, document: true });
  });

  // inferred: each change's summary (as get_history returns it) is rendered verbatim.
  test('R13 history: every change of the item, agent and web', async () => {
    for (const item of [s.drill, s.lamp]) {
      const p = await page(owner, `/items/${item.id}`);
      const changes = await allHistory(agent, { itemId: item.id });
      expect(changes.length).toBeGreaterThan(1);
      for (const c of changes) {
        expect({ item: item.name, summary: c.summary, shown: p.text.includes(String(c.summary)) }).toEqual({
          item: item.name,
          summary: c.summary,
          shown: true,
        });
      }
    }
  });
});

describe('R13 Activity and Settings screens', () => {
  test('R13 /activity → 200 listing the latest change', async () => {
    const p = await page(owner, '/activity');
    const [latest] = await allHistory(agent);
    expect({ status: p.status, latest: p.text.includes(String(latest.summary)) }).toEqual({ status: 200, latest: true });
  });

  test('R13 /settings → 200 with the grant client name and the key prefix', async () => {
    const u = await Session.newUser();
    const { client } = await connected(u);
    const res = await u.json('/api/api-keys', 'POST', { name: 'Settings key scr', scope: 'read' });
    const { data } = (await res.json()) as { data: { id: string; key: string } };
    const [{ key_prefix: prefix }] = await withTestSql(
      (sql) => sql<{ key_prefix: string }[]>`select key_prefix from api_keys where id = ${data.id}`
    );
    const p = await page(u, '/settings');
    expect({
      status: p.status,
      client: p.text.includes(client.client_name),
      keyName: p.text.includes('Settings key scr'),
      prefix: p.text.includes(prefix),
      secret: p.html.includes(data.key),
    }).toEqual({ status: 200, client: true, keyName: true, prefix: true, secret: false });
  });
});

describe('R13 anonymous visitors are sent to sign-in with the URL kept', () => {
  test.each([
    ['/'],
    ['/?q=drill'],
    ['/activity?cursor=abc'],
    ['/settings'],
    ['/items/00000000-0000-4000-8000-000000000000'],
    ['/locations/00000000-0000-4000-8000-000000000000?q=lamp'],
    ['/containers/00000000-0000-4000-8000-000000000000'],
  ])('R13 %s', async (path) => {
    const p = await page(null, path);
    const loc = new URL(p.location ?? '/', 'http://x');
    expect({
      redirect: p.status >= 300 && p.status < 400,
      to: loc.pathname,
      callbackUrl: loc.searchParams.get('callbackUrl') && pathOf(loc.searchParams.get('callbackUrl') as string),
    }).toEqual({ redirect: true, to: '/auth/signin', callbackUrl: path });
  });
});

describe('R13 nav: exactly Inventory, Activity, Settings and sign-out', () => {
  test.each([
    ['/', () => '/'],
    ['location', () => url.home()],
    ['area', () => url.garage()],
    ['container', () => url.bin3()],
    ['item', () => `/items/${s.drill.id}`],
    ['/activity', () => '/activity'],
    ['/settings', () => '/settings'],
  ])('R13 %s', async (label, path) => {
    const p = await page(owner, path());
    const nav = appNav(p.html) ?? '';
    // inferred: sign-out is a control labelled "Sign out" (a button, or a link to Auth.js sign-out).
    const links = hrefs(nav)
      .map(pathOf)
      .filter((h) => !/signout|sign-out/i.test(h));
    const text = hrefs(nav).length ? nav.replace(/<[^>]+>/g, ' ') : '';
    expect({
      label,
      status: p.status,
      links: [...links].sort(),
      labels: ['Inventory', 'Activity', 'Settings'].every((l) => text.includes(l)),
      signOut: /sign\s*out/i.test(text),
    }).toEqual({ label, status: 200, links: ['/', '/activity', '/settings'], labels: true, signOut: true });
  });
});

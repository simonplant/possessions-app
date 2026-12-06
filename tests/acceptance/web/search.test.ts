import { Session } from '../../support/client';
import { Agent, seed, type ItemOut, type Seed } from '../../support/mcp';
import { hasPath, itemLinks, nextLink, page, pathOf } from '../../support/web';

// plan-w5.md, Search results (R13): `/?q=` and place URLs with `?q=` render searchItems results as the
// grid with path, a Next link from nextCursor (`?cursor=`); a tampered cursor is an error page, not 500.

let user: Session;
let agent: Agent;
let s: Seed;
let byName: ItemOut;
let byCategory: ItemOut;
let byDescription: ItemOut;
let outside: ItemOut;
let bystander: ItemOut;
let paged: string[];

beforeAll(async () => {
  user = await Session.newUser();
  agent = await Agent.connect(user);
  s = await seed(agent, ' srch');
  const add = async (items: Array<Record<string, unknown>>) =>
    (await agent.ok<{ items: ItemOut[] }>('add_items', { items })).items;
  [byName, byCategory, byDescription, bystander] = await add([
    { name: 'Zebrafoo kettle', placeId: s.bin3.id },
    { name: 'Teapot', category: 'Quokkaware', placeId: s.bin3.id },
    { name: 'Saucer', description: 'a wombatish saucer', placeId: s.bin3.id },
    { name: 'Plain mug', placeId: s.bin3.id },
  ]);
  [outside] = await add([{ name: 'Zebrafoo toaster', placeId: s.office.id }]);
  paged = [];
  for (let k = 0; k < 3; k++) {
    const batch = await add(
      Array.from({ length: 40 }, (_, i) => ({ name: `Pagetok item ${k * 40 + i}`, placeId: s.cabin.id }))
    );
    paged.push(...batch.map((i) => i.id));
  }
}, 60_000);
afterAll(async () => {
  await agent?.close();
});

describe('R13 /?q= finds items by name, category and description, with their path', () => {
  test.each([
    ['name', 'zebrafoo', () => byName],
    ['category', 'quokkaware', () => byCategory],
    ['description', 'wombatish', () => byDescription],
  ])('R13 by %s', async (field, q, want) => {
    // Oracle: searchItems (MCP search_items) finds it by this field.
    const oracle = await agent.ok<{ items: ItemOut[] }>('search_items', { query: q, limit: 100 });
    expect({ field, oracle: oracle.items.map((x) => x.id).includes(want().id) }).toEqual({ field, oracle: true });
    const p = await page(user, `/?q=${q}`);
    const shown = itemLinks(p.html);
    expect({
      field,
      status: p.status,
      found: shown.has(want().id),
      path: hasPath(p.text, want().path),
      // A non-matching item in the same place is not a result.
      bystander: shown.has(bystander.id),
    }).toEqual({ field, status: 200, found: true, path: true, bystander: false });
  });
});

describe('R13 scoped search on a place URL', () => {
  test.each([
    ['container', () => `/containers/${s.bin3.id}`, () => s.bin3.id],
    ['area', () => `/locations/${s.home.id}/areas/${s.garage.id}`, () => s.garage.id],
    ['location', () => `/locations/${s.home.id}`, () => s.home.id],
  ])('R13 %s ?q= shows what searchItems scoped to the place returns', async (kind, path, placeId) => {
    // Oracle: search_items with the same query and placeId. Office is under Home, so only the location
    // scope reaches the toaster.
    const oracle = new Set(
      (await agent.ok<{ items: ItemOut[] }>('search_items', { query: 'zebrafoo', placeId: placeId(), limit: 100 })).items.map(
        (x) => x.id
      )
    );
    expect({ kind, kettle: oracle.has(byName.id), toaster: oracle.has(outside.id) }).toEqual({
      kind,
      kettle: true,
      toaster: kind === 'location',
    });
    const p = await page(user, `${path()}?q=zebrafoo`);
    const shown = itemLinks(p.html);
    expect({
      kind,
      status: p.status,
      inside: shown.has(byName.id),
      elsewhere: shown.has(outside.id),
      nonMatch: shown.has(bystander.id),
    }).toEqual({ kind, status: 200, inside: true, elsewhere: oracle.has(outside.id), nonMatch: false });
  });

  test('R13 a match in another location is excluded', async () => {
    const p = await page(user, `/locations/${s.cabin.id}?q=zebrafoo`);
    const shown = itemLinks(p.html);
    expect({ status: p.status, kettle: shown.has(byName.id), toaster: shown.has(outside.id) }).toEqual({
      status: 200,
      kettle: false,
      toaster: false,
    });
    const q = await page(user, `/locations/${s.cabin.id}?q=pagetok`);
    expect(itemLinks(q.html).size).toBeGreaterThan(0);
  });
});

describe('R13 search paging', () => {
  test('R13 Next links (?cursor=) page through every result once', async () => {
    const seen: string[] = [];
    let path: string | undefined = '/?q=pagetok';
    let pages = 0;
    while (path && pages < 20) {
      const p = await page(user, path);
      expect({ path, status: p.status }).toEqual({ path, status: 200 });
      seen.push(...[...itemLinks(p.html)].filter((id) => paged.includes(id)));
      const next = nextLink(p.html);
      path = next ? pathOf(next) : undefined;
      pages++;
    }
    expect({ pages: pages > 1, duplicates: seen.length - new Set(seen).size }).toEqual({ pages: true, duplicates: 0 });
    expect([...seen].sort()).toEqual([...paged].sort());
  });

  test('R13 the Next link keeps the query', async () => {
    const p = await page(user, '/?q=pagetok');
    const next = new URL(nextLink(p.html) ?? '/', 'http://x');
    expect({ q: next.searchParams.get('q'), cursor: !!next.searchParams.get('cursor') }).toEqual({
      q: 'pagetok',
      cursor: true,
    });
  });

  const flip = (c: string) => `${c.slice(0, -2)}${c.at(-2) === 'A' ? 'B' : 'A'}${c.at(-1)}`;

  test('oracle: searchItems refuses a cursor with one character changed', async () => {
    const first = await agent.ok<{ nextCursor?: string | null }>('search_items', { query: 'pagetok', limit: 50 });
    expect(typeof first.nextCursor).toBe('string');
    const e = await agent.err('search_items', { query: 'pagetok', limit: 50, cursor: flip(first.nextCursor as string) });
    expect(e.code).toBe('INVALID_INPUT');
  });

  test.each([
    ['garbage', async () => 'garbage'],
    ['a real cursor with one character changed', async () => {
      const p = await page(user, '/?q=pagetok');
      return flip(new URL(nextLink(p.html) ?? '/', 'http://x').searchParams.get('cursor') ?? '');
    }],
  ])('R13 a tampered cursor (%s) → an error page, not 500, listing no results', async (label, cursor) => {
    const p = await page(user, `/?q=pagetok&cursor=${encodeURIComponent(await cursor())}`);
    // inferred: the error page is an HTML page with a 4xx or 200 status.
    expect({
      label,
      serverError: p.status >= 500,
      results: [...itemLinks(p.html)].filter((id) => paged.includes(id)).length,
    }).toEqual({ label, serverError: false, results: 0 });
  });
});

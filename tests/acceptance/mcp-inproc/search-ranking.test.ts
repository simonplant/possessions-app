import { InprocAgent, boot } from '../../support/inproc-mcp';
import type { ItemOut } from '../../support/mcp';

// search_items ranking tiers, synonyms and cursor paging (plan-w3.md, Interface: with `query`, ranked
// exact name > name prefix > name word > fuzzy name/description/category; `nextCursor?`; an opaque
// cursor). Each describe has its own user, so every expected list is the whole result.

type Page = { items: ItemOut[]; nextCursor?: string | null };

beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
});

const names = async (a: InprocAgent, args: Record<string, unknown>) =>
  (await a.ok<Page>('search_items', { limit: 100, ...args })).items.map((i) => i.name);

/** Every page from the first, following nextCursor; fails past `max` pages. */
async function pages(a: InprocAgent, args: Record<string, unknown>, max = 100) {
  const out: Page[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < max; n++) {
    const p = await a.ok<Page>('search_items', { ...args, ...(cursor ? { cursor } : {}) });
    out.push(p);
    cursor = p.nextCursor ?? undefined;
    if (!cursor) return out;
  }
  throw new Error(`more than ${max} pages`);
}

describe('ranking tiers', () => {
  let a: InprocAgent;
  beforeAll(async () => {
    a = await InprocAgent.connect();
    // Added in reverse rank order, so a newest-first or insertion order cannot pass for ranking.
    await a.ok('add_items', {
      items: [
        { name: 'Reading light', description: 'a small lamp for the bedside' },
        { name: 'Desk lamp' },
        { name: 'Lamp shade' },
        { name: 'Lamp' },
      ],
    });
    await a.ok('add_items', {
      items: [
        { name: 'Bulb pack', category: 'Lighting' },
        { name: 'Torch', category: 'Lightweight gear' },
        { name: 'Floor lampstand' },
        { name: 'Kayak', category: 'Boats' },
      ],
    });
  });
  afterAll(async () => {
    await a?.close();
  });

  test('exact name > name prefix > name word > fuzzy description', async () => {
    const found = await names(a, { query: 'lamp' });
    const order = ['Lamp', 'Lamp shade', 'Desk lamp', 'Reading light'].map((n) => found.indexOf(n));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(found.slice(0, 2)).toEqual(['Lamp', 'Lamp shade']);
    // Order inside the name-word tier is unspecified.
    expect(found.slice(2, 4).sort()).toEqual(['Desk lamp', 'Floor lampstand']);
  });

  test('an exact name ranks first regardless of case', async () => {
    // inferred: matching is case-insensitive (search.test.ts).
    expect((await names(a, { query: 'LAMP' }))[0]).toBe('Lamp');
  });

  // inferred: a word inside the name starting with the term ("lampstand") is a name-word match, so it
  // ranks above an item matching only in its description.
  test('a word-prefix match inside a name is found, above a description-only match', async () => {
    const found = await names(a, { query: 'lamp' });
    expect(found).toContain('Floor lampstand');
    expect(found.indexOf('Floor lampstand')).toBeLessThan(found.indexOf('Reading light'));
  });

  test('a category equal to the query finds its item', async () => {
    expect(await names(a, { query: 'Lighting' })).toContain('Bulb pack');
    expect(await names(a, { query: 'boats' })).toEqual(['Kayak']);
  });

  test('a category starting with the query finds its item', async () => {
    const found = await names(a, { query: 'Light' });
    expect(found).toEqual(expect.arrayContaining(['Bulb pack', 'Torch']));
    expect(await names(a, { query: 'boa' })).toEqual(['Kayak']);
  });

  test('every match appears once', async () => {
    const found = await names(a, { query: 'lamp' });
    expect(new Set(found).size).toBe(found.length);
  });

  test('ranked results page in rank order', async () => {
    const unpaged = await names(a, { query: 'lamp' });
    const paged = (await pages(a, { query: 'lamp', limit: 1 })).flatMap((p) =>
      p.items.map((i) => i.name)
    );
    expect(paged).toEqual(unpaged);
  });
});

// inferred: plan-w3.md names synonymsFor but not its table; couch/sofa/settee are taken as one group
// (the D1-003 acceptance pairs plus the brief's "settee" → sofa).
describe('synonyms', () => {
  let a: InprocAgent;
  const id: Record<string, string> = {};
  beforeAll(async () => {
    a = await InprocAgent.connect();
    const { items } = await a.ok<{ items: ItemOut[] }>('add_items', {
      items: [
        { name: 'Sofa', category: 'Furniture' },
        { name: 'Living room seat', category: 'Sofa' },
        { name: 'Couch', category: 'Sofa', description: 'a settee in the den' },
        { name: 'Bookshelf', category: 'Furniture' },
        { name: 'Patio thing' },
      ],
    });
    for (const i of items) id[i.name] = i.id;
    // inferred: add_items takes no notes (CONTRACT); update_item sets them.
    await a.ok('update_item', { itemId: id['Patio thing'], notes: 'really a garden couch' });
  });
  afterAll(async () => {
    await a?.close();
  });

  test('a term known only as a synonym finds the item ("settee" → Sofa)', async () => {
    expect(await names(a, { query: 'settee' })).toContain('Sofa');
  });

  test('a synonym matching a category finds the item', async () => {
    expect(await names(a, { query: 'couch' })).toContain('Living room seat');
  });

  // inferred: notes are searched for the query's synonyms (the brief; the plan lists name,
  // description and category).
  test('a synonym matching notes finds the item', async () => {
    expect(await names(a, { query: 'sofa' })).toContain('Patio thing');
  });

  test('an item hit by several synonyms appears once', async () => {
    // "Couch" matches couch by name, sofa by category and settee by description.
    for (const query of ['couch', 'sofa', 'settee']) {
      const found = (await a.ok<Page>('search_items', { query, limit: 100 })).items.map(
        (i) => i.id
      );
      expect({ query, hits: found.filter((x) => x === id.Couch).length }).toEqual({
        query,
        hits: 1,
      });
      expect({ query, unique: new Set(found).size === found.length }).toEqual({
        query,
        unique: true,
      });
    }
  });

  test('a synonym search leaves out unrelated items', async () => {
    expect(await names(a, { query: 'settee' })).not.toContain('Bookshelf');
  });
});

describe('cursor paging', () => {
  let a: InprocAgent;
  const made: string[] = [];
  beforeAll(async () => {
    a = await InprocAgent.connect();
    // 30 items, one batch of 25 and one of 5: limit 2 runs 15 pages, offsets well past 10.
    for (const [from, n] of [
      [0, 25],
      [25, 5],
    ]) {
      const { items } = await a.ok<{ items: ItemOut[] }>('add_items', {
        items: Array.from({ length: n }, (_, i) => ({ name: `Peg ${String(from + i).padStart(2, '0')}` })),
      });
      made.push(...items.map((i) => i.id));
    }
  });
  afterAll(async () => {
    await a?.close();
  });

  test('more than ten pages return every item exactly once, in the unpaged order', async () => {
    const ps = await pages(a, { limit: 2 });
    expect(ps).toHaveLength(15);
    const ids = ps.flatMap((p) => p.items.map((i) => i.id));
    expect(ids).toHaveLength(30);
    expect(new Set(ids).size).toBe(30);
    expect([...ids].sort()).toEqual([...made].sort());
    expect(ids).toEqual(
      (await a.ok<Page>('search_items', { limit: 100 })).items.map((i) => i.id)
    );
  });

  test('a query result of more than ten pages returns every match exactly once', async () => {
    const ps = await pages(a, { query: 'Peg', limit: 2 });
    const ids = ps.flatMap((p) => p.items.map((i) => i.id));
    expect(ps.length).toBeGreaterThan(10);
    expect([...ids].sort()).toEqual([...made].sort());
  });

  test('the last page has no nextCursor; every earlier page has one', async () => {
    const ps = await pages(a, { limit: 4 });
    expect(ps.map((p) => p.items.length)).toEqual([4, 4, 4, 4, 4, 4, 4, 2]);
    expect(ps.slice(0, -1).every((p) => typeof p.nextCursor === 'string')).toBe(true);
    expect(ps[ps.length - 1].nextCursor ?? null).toBeNull();
  });

  test('one page holding every match has no nextCursor', async () => {
    const p = await a.ok<Page>('search_items', { limit: 100 });
    expect(p.items).toHaveLength(30);
    expect(p.nextCursor ?? null).toBeNull();
  });

  // inferred: a full final page carries no nextCursor (plan: `nextCursor?`, present only with more).
  test('a full last page (an exact multiple of limit) has no nextCursor', async () => {
    const ps = await pages(a, { limit: 5 });
    expect(ps.map((p) => p.items.length)).toEqual([5, 5, 5, 5, 5, 5]);
    expect(ps[ps.length - 1].nextCursor ?? null).toBeNull();
  });

  test('order within one add_items batch is the same on every call and every paging', async () => {
    const first = (await a.ok<Page>('search_items', { limit: 100 })).items.map((i) => i.id);
    const second = (await a.ok<Page>('search_items', { limit: 100 })).items.map((i) => i.id);
    expect(second).toEqual(first);
    for (const limit of [1, 3, 7]) {
      const paged = (await pages(a, { limit })).flatMap((p) => p.items.map((i) => i.id));
      expect({ limit, paged }).toEqual({ limit, paged: first });
    }
    // The 25-item batch is one change: its members still come back in one fixed order.
    const batch = new Set(made.slice(0, 25));
    const inBatch = first.filter((x) => batch.has(x));
    expect(inBatch).toHaveLength(25);
    const again = (await a.ok<Page>('search_items', { query: 'Peg', limit: 100 })).items
      .map((i) => i.id)
      .filter((x) => batch.has(x));
    const againToo = (await a.ok<Page>('search_items', { query: 'Peg', limit: 100 })).items
      .map((i) => i.id)
      .filter((x) => batch.has(x));
    expect(againToo).toEqual(again);
  });

  test('newest first across batches: the later batch comes before the earlier one', async () => {
    const ids = (await a.ok<Page>('search_items', { limit: 100 })).items.map((i) => i.id);
    const late = new Set(made.slice(25));
    expect(ids.slice(0, 5).every((x) => late.has(x))).toBe(true);
  });
});

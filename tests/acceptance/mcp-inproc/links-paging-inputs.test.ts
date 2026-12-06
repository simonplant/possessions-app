import { InprocAgent } from '../../support/inproc-mcp';
import { bootOAuth } from '../../support/oauth-inproc';
import { png, tokenOf, viewLinkRows, type CaptureLinkOut, type CaptureOut, type CapturesPage, type Photo } from '../../support/links';
import { accepted, uploadInproc } from '../../support/links-inproc';
import { seed, type PlaceOut, type Seed } from '../../support/mcp';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// R17 list_captures paging (plan-w6.md, MCP tools: unprocessed only, oldest first, `cursor?`) and R16
// get_view_link input combinations (`id` for place and item; `query` for search), in process.

let alice: InprocAgent;
let s: Seed;
let PNG: Uint8Array;

beforeAll(async () => {
  await bootOAuth();
  alice = await InprocAgent.connect();
  s = await seed(alice, ' lp');
  PNG = await png();
});
afterAll(async () => {
  await alice?.close();
});

const box = async (name: string) =>
  (await alice.ok<{ place: PlaceOut }>('create_place', { kind: 'container', name, parentId: s.garage.id })).place;

/** Uploads `names.length` photos to `placeId` in requests of at most 10 (one change each). */
async function fill(placeId: string, names: string[]) {
  const l = await alice.ok<CaptureLinkOut>('create_capture_link', { placeId });
  for (let i = 0; i < names.length; i += 10) {
    const photos: Photo[] = names.slice(i, i + 10).map((name) => ({ bytes: PNG, type: 'image/png', name }));
    const up = await uploadInproc(tokenOf(l.url), photos);
    if (!accepted(up.status)) throw new Error(`upload ${up.status}: ${up.text}`);
  }
}
const names = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${String(i).padStart(2, '0')}.png`);
const page = (args: Record<string, unknown>) => alice.ok<CapturesPage>('list_captures', args);

describe('R17 list_captures paging', () => {
  // inferred: a page holds 25 captures (the task's stated page size).
  test('R17 26 captures → 25 oldest first with nextCursor, then the 26th with none; no overlap, none missing', async () => {
    const place = await box('Paged lp');
    const all = names('p', 26);
    await fill(place.id, all); // 10, 10, 6: the 25/26 boundary falls inside the third request
    const one = await page({ placeId: place.id });
    const two = one.nextCursor ? await page({ placeId: place.id, cursor: one.nextCursor }) : { captures: [] as CaptureOut[] };
    const ids = [...one.captures, ...two.captures].map((c) => c.id);
    expect({
      sizes: [one.captures.length, two.captures.length],
      cursor: typeof one.nextCursor,
      last: two.nextCursor ?? null,
      overlap: one.captures.filter((c) => two.captures.some((d) => d.id === c.id)).length,
      distinct: new Set(ids).size,
      order: [...one.captures, ...two.captures].map((c) => c.filename),
    }).toEqual({ sizes: [25, 1], cursor: 'string', last: null, overlap: 0, distinct: 26, order: all });
  });

  test('R17 exactly 25 captures → one page, no nextCursor', async () => {
    const place = await box('Full lp');
    const all = names('q', 25);
    await fill(place.id, all);
    const one = await page({ placeId: place.id });
    expect({ order: one.captures.map((c) => c.filename), next: one.nextCursor ?? null }).toEqual({ order: all, next: null });
  });

  test('R17 since + cursor: both pages keep the since filter; older captures never appear', async () => {
    const place = await box('Since lp');
    await fill(place.id, names('old', 3));
    await new Promise((r) => setTimeout(r, 300));
    const fresh = names('new', 26);
    await fill(place.id, fresh);
    // The first new capture's createdAt, read by paging without `since`.
    const head = await page({ placeId: place.id });
    const firstNew = head.captures.find((c) => c.filename === 'new00.png');
    if (!firstNew) throw new Error('new00.png not on the first page');
    const since = firstNew.createdAt;
    const one = await page({ placeId: place.id, since });
    const two = one.nextCursor ? await page({ placeId: place.id, since, cursor: one.nextCursor }) : { captures: [] as CaptureOut[], nextCursor: null };
    // inferred: `since` still applies beside a cursor, so a future instant empties the second page.
    const future = new Date(Date.now() + 3_600_000).toISOString();
    const late = one.nextCursor ? await page({ placeId: place.id, since: future, cursor: one.nextCursor }) : null;
    expect({
      sizes: [one.captures.length, two.captures.length],
      order: [...one.captures, ...two.captures].map((c) => c.filename),
      last: two.nextCursor ?? null,
      late: late ? [late.captures.length, late.nextCursor ?? null] : null,
    }).toEqual({ sizes: [25, 1], order: fresh, last: null, late: [0, null] });
  }, 60_000);

  const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64');
  const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64url');
  // inferred: a cursor that is not one the tool issued is INVALID_INPUT naming `cursor`.
  const JUNK: Array<[string, () => string]> = [
    ['not base64 at all', () => '!!!'],
    ['base64 of non-JSON bytes', () => b64(Buffer.from([0xff, 0xfe, 0x00, 0x81, 0x7f]))],
    ['base64url of non-JSON bytes', () => b64url(Buffer.from([0xfb, 0xff, 0xbf, 0x00]))],
    ['base64 of plain text', () => b64('hello cursor')],
    ['base64 of a JSON object of the wrong shape', () => b64(JSON.stringify({ a: 1 }))],
    ['base64url of a JSON array', () => b64url(JSON.stringify([1, 2]))],
    ['base64 of JSON null', () => b64('null')],
    ['base64 of a JSON string', () => b64(JSON.stringify('x'))],
    ['base64url of a JSON number', () => b64url('42')],
    ['an empty string', () => ''],
  ];
  // R17 R9: a real cursor's decoded bytes with 'x' appended, re-encoded, is not a cursor the tool issued.
  test('R17 R9 a real cursor with junk appended before encoding → INVALID_INPUT naming cursor', async () => {
    const place = await box('Tail lp');
    await fill(place.id, names('t', 26));
    const one = await page({ placeId: place.id });
    if (!one.nextCursor) throw new Error('no nextCursor after 26 captures');
    const tampered = b64url(Buffer.concat([Buffer.from(one.nextCursor, 'base64url'), Buffer.from('x')]));
    const control = await page({ placeId: place.id, cursor: one.nextCursor });
    const e = await alice.err('list_captures', { placeId: place.id, cursor: tampered });
    expect({ control: control.captures.length, differs: tampered !== one.nextCursor, code: e.code, field: e.field }).toEqual({
      control: 1,
      differs: true,
      code: 'INVALID_INPUT',
      field: 'cursor',
    });
  }, 60_000);

  test.each(JUNK)('R17 R9 a cursor that is %s → INVALID_INPUT naming cursor', async (label, cursor) => {
    const place = await box(`Junk ${label.slice(0, 20)} lp`);
    await fill(place.id, names('j', 1));
    const control = await page({ placeId: place.id });
    const e = await alice.err('list_captures', { placeId: place.id, cursor: cursor() });
    expect({ label, control: control.captures.length, code: e.code, field: e.field }).toEqual({
      label,
      control: 1,
      code: 'INVALID_INPUT',
      field: 'cursor',
    });
  });
});

describe('R16 get_view_link: id and query belong to their views', () => {
  const BAD: Array<[string, () => Record<string, unknown>]> = [
    ['search with a whitespace-only query', () => ({ view: 'search', query: '   ' })],
    ['search with a tab-and-newline query', () => ({ view: 'search', query: '\t\n' })],
    ['search with an id', () => ({ view: 'search', query: 'Drill', id: s.drill.id })],
    ['activity with an id', () => ({ view: 'activity', id: s.home.id })],
    ['place with a query', () => ({ view: 'place', id: s.garage.id, query: 'Drill' })],
    // inferred: the same rule holds for the item and activity views.
    ['item with a query', () => ({ view: 'item', id: s.drill.id, query: 'Drill' })],
    ['activity with a query', () => ({ view: 'activity', query: 'Drill' })],
  ];
  test.each(BAD)('R16 R9 %s → INVALID_INPUT; no row', async (label, args) => {
    const control = await alice.ok('get_view_link', { view: 'search', query: 'Drill' });
    const before = (await viewLinkRows(alice.userId)).length;
    const e = await alice.err('get_view_link', args());
    expect({ label, control: typeof control.url, code: e.code, rows: (await viewLinkRows(alice.userId)).length }).toEqual({
      label,
      control: 'string',
      code: 'INVALID_INPUT',
      rows: before,
    });
  });
});

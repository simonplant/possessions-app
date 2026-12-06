import { InprocAgent } from '../../support/inproc-mcp';
import { bootOAuth } from '../../support/oauth-inproc';
import { tokenOf, type ViewLinkOut } from '../../support/links';
import { fileInproc } from '../../support/links-inproc';
import { PDF_B64, PNG_B64, seed, type FileOut, type ItemOut, type Seed } from '../../support/mcp';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// R16 files (plan-w6.md, Web: `/api/v/[token]/files/[fileId]` serves "a file of the link's user whose item
// is the item view's item or lies under the place view's place; anything else 404"; Tests: R16 files), in
// process: which files each kind of view link serves, across the location › area › container hierarchy.

let owner: InprocAgent;
let bob: InprocAgent;
let s: Seed;
const f: Record<string, FileOut> = {};
const PNG = Buffer.from(PNG_B64, 'base64');
const PDF = Buffer.from(PDF_B64, 'base64');

const attach = async (agent: InprocAgent, itemId: string, kind: string, base64: string, mimeType: string) =>
  (await agent.ok<{ file: FileOut }>('attach_file', { itemId, kind, base64, mimeType })).file;
const addItem = async (agent: InprocAgent, entry: Record<string, unknown>) =>
  (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [entry] })).items[0];
const link = async (agent: InprocAgent, args: Record<string, unknown>) =>
  tokenOf((await agent.ok<ViewLinkOut>('get_view_link', args)).url);

beforeAll(async () => {
  await bootOAuth();
  owner = await InprocAgent.connect();
  bob = await InprocAgent.connect();
  s = await seed(owner, ' lf');
  const sb = await seed(bob, ' lf-b');
  const shelf = await addItem(owner, { name: 'Shelf lf', placeId: s.home.id });
  const loose = await addItem(owner, { name: 'Loose lf' });
  f.drill = await attach(owner, s.drill.id, 'photo', PNG_B64, 'image/png');
  f.receipt = await attach(owner, s.drill.id, 'receipt', PDF_B64, 'application/pdf');
  f.lamp = await attach(owner, s.lamp.id, 'photo', PNG_B64, 'image/png');
  f.shelf = await attach(owner, shelf.id, 'photo', PNG_B64, 'image/png');
  f.loose = await attach(owner, loose.id, 'photo', PNG_B64, 'image/png');
  f.bob = await attach(bob, sb.drill.id, 'photo', PNG_B64, 'image/png');
});
afterAll(async () => {
  await owner?.close();
  await bob?.close();
});

const FILES = ['drill', 'receipt', 'lamp', 'shelf', 'loose', 'bob'] as const;
/** The status of every file through `token`, by name. */
const served = async (token: string) =>
  Object.fromEntries(await Promise.all(FILES.map(async (n) => [n, (await fileInproc(token, f[n].id)).status] as const)));
const grid = (ok: Array<(typeof FILES)[number]>) => Object.fromEntries(FILES.map((n) => [n, ok.includes(n) ? 200 : 404]));

describe('R16 which files a view link serves', () => {
  // Drill (photo + receipt) in Home › Garage › Bin 3; Lamp in Home › Office; Shelf directly in Home;
  // Loose has no place; Bob's photo is another user's.
  const CASES: Array<[string, () => Record<string, unknown>, Array<(typeof FILES)[number]>]> = [
    ['item view (Drill)', () => ({ view: 'item', id: s.drill.id }), ['drill', 'receipt']],
    ['item view (Lamp)', () => ({ view: 'item', id: s.lamp.id }), ['lamp']],
    ['place view on the location (Home)', () => ({ view: 'place', id: s.home.id }), ['drill', 'receipt', 'lamp', 'shelf']],
    ['place view on an area (Garage)', () => ({ view: 'place', id: s.garage.id }), ['drill', 'receipt']],
    ['place view on the container (Bin 3)', () => ({ view: 'place', id: s.bin3.id }), ['drill', 'receipt']],
    ['place view on the sibling area (Office)', () => ({ view: 'place', id: s.office.id }), ['lamp']],
    ['place view on another location (Cabin)', () => ({ view: 'place', id: s.cabin.id }), []],
    ['search view', () => ({ view: 'search', query: 'lf' }), []],
    ['activity view', () => ({ view: 'activity' }), []],
  ];
  test.each(CASES)('R16 R2 %s → 200 for exactly the files under it; 404 for every other', async (label, args, ok) => {
    const token = await link(owner, args());
    expect({ label, served: await served(token) }).toEqual({ label, served: grid(ok) });
  });

  test('R16 the item view serves the photo bytes, its webp thumbnail and the document bytes', async () => {
    const token = await link(owner, { view: 'item', id: s.drill.id });
    const full = await fileInproc(token, f.drill.id);
    const thumb = await fileInproc(token, f.drill.id, true);
    const doc = await fileInproc(token, f.receipt.id);
    expect({
      full: [full.status, Buffer.from(await full.arrayBuffer()).equals(PNG)],
      thumb: [thumb.status, (thumb.headers.get('content-type') ?? '').startsWith('image/webp'), (await thumb.arrayBuffer()).byteLength > 0],
      doc: [doc.status, Buffer.from(await doc.arrayBuffer()).equals(PDF)],
    }).toEqual({ full: [200, true], thumb: [200, true, true], doc: [200, true] });
  });

  test('R16 a place view serves the thumbnail of a file under it, not one outside it', async () => {
    const token = await link(owner, { view: 'place', id: s.home.id });
    const inside = await fileInproc(token, f.drill.id, true);
    const outside = await fileInproc(token, f.loose.id, true);
    const foreign = await fileInproc(token, f.bob.id, true);
    expect({
      inside: [inside.status, (inside.headers.get('content-type') ?? '').startsWith('image/webp')],
      outside: outside.status,
      foreign: foreign.status,
    }).toEqual({ inside: [200, true], outside: 404, foreign: 404 });
  });

  test('R16 R2 a deleted item’s file → 404 through its item view and through a place view above it', async () => {
    const doomed = await addItem(owner, { name: 'Doomed lf', placeId: s.bin3.id });
    const file = await attach(owner, doomed.id, 'photo', PNG_B64, 'image/png');
    const itemToken = await link(owner, { view: 'item', id: doomed.id });
    const placeToken = await link(owner, { view: 'place', id: s.garage.id });
    const status = async () => ({
      item: (await fileInproc(itemToken, file.id)).status,
      itemThumb: (await fileInproc(itemToken, file.id, true)).status,
      place: (await fileInproc(placeToken, file.id)).status,
    });
    const before = await status();
    await owner.ok('delete_item', { itemId: doomed.id });
    expect({ before, after: await status(), sibling: (await fileInproc(placeToken, f.drill.id)).status }).toEqual({
      before: { item: 200, itemThumb: 200, place: 200 },
      after: { item: 404, itemThumb: 404, place: 404 },
      sibling: 200,
    });
  });

  test('R16 R2 a file of an item moved out of the place → 404 through the place view', async () => {
    const mover = await addItem(owner, { name: 'Mover lf', placeId: s.bin3.id });
    const file = await attach(owner, mover.id, 'photo', PNG_B64, 'image/png');
    const token = await link(owner, { view: 'place', id: s.garage.id });
    const before = (await fileInproc(token, file.id)).status;
    await owner.ok('move_items', { itemIds: [mover.id], toPlaceId: s.cabin.id });
    expect({ before, after: (await fileInproc(token, file.id)).status }).toEqual({ before: 200, after: 404 });
  });
});

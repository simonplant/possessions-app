import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import type { CallToolResult } from '@modelcontextprotocol/client';
import sharp from 'sharp';
import { png } from '../../support/links';
import { InprocAgent, boot } from '../../support/inproc-mcp';
import {
  COVER_CAP,
  COVERS,
  ITEM_PHOTO_CAP,
  THUMBNAILS,
  UI_CAPABILITIES,
  type ItemDetail,
  type ItemOut,
  type PlaceOut,
} from '../../support/mcp';
import { withTestSql } from '../../support/sql';

// R18 photos for the view (intent/mcp-core/plan-w7.md, Photos for the view; Tests that prove R18):
// get_place, search_items and get_item carry `_meta["possessions/thumbnails"]` ({ fileId: data URI of the
// stored WebP thumbnail }) and `_meta["possessions/covers"]` ({ itemId: fileId }); at most 24 covers and 8
// item photos; a missing blob is skipped; nothing crosses users (R2). Photos are real images attached
// through attach_file (base64); stored thumbnails are read from the in-process storage root.

const APP = 'https://apps-photos.inproc.example';
const DATA_WEBP = 'data:image/webp;base64,';
let alice: InprocAgent;
let legacy: InprocAgent;
let bob: InprocAgent;

beforeAll(async () => {
  await boot({ NEXT_PUBLIC_APP_URL: APP, MCP_RATE_LIMIT_PER_MINUTE: '100000' });
  alice = await InprocAgent.connect({ capabilities: UI_CAPABILITIES });
  legacy = await InprocAgent.connect({ userId: alice.userId, era: 'legacy', capabilities: UI_CAPABILITIES });
  bob = await InprocAgent.connect({ capabilities: UI_CAPABILITIES });
});
afterAll(async () => {
  await alice?.close();
  await legacy?.close();
  await bob?.close();
});

const storageRoot = () => {
  const root = process.env.LOCAL_STORAGE_PATH;
  if (!root) throw new Error('LOCAL_STORAGE_PATH unset: run through jest.db.config.mjs');
  return root;
};
// inferred: the local storage provider keeps a key at <LOCAL_STORAGE_PATH>/<key>
// (tests/acceptance/links/account-deletion.test.ts makes the same inference).
const blobPath = (key: string) => join(storageRoot(), key);
const fileKeys = async (fileId: string) =>
  withTestSql(async (sql) => {
    const [row] = await sql<{ storage_key: string; thumbnail_key: string | null }[]>`
      select storage_key, thumbnail_key from item_files where id = ${fileId}`;
    if (!row) throw new Error(`no item_files row ${fileId}`);
    return row;
  });

/** A distinct real PNG per index. */
const colour = (i: number) => ({ r: (i * 37) % 256, g: (i * 91) % 256, b: (i * 53 + 17) % 256 });
const photoB64 = async (i: number) => Buffer.from(await png(colour(i))).toString('base64');

async function attachPhoto(a: InprocAgent, itemId: string, i: number): Promise<string> {
  const { file } = await a.ok<{ file: { id: string } }>('attach_file', {
    itemId,
    kind: 'photo',
    base64: await photoB64(i),
    mimeType: 'image/png',
  });
  return file.id;
}

async function place(a: InprocAgent, name: string, parentId?: string): Promise<PlaceOut> {
  const kind = parentId ? 'area' : 'location';
  return (await a.ok<{ place: PlaceOut }>('create_place', { kind, name, ...(parentId ? { parentId } : {}) })).place;
}

async function items(a: InprocAgent, placeId: string, names: string[]): Promise<ItemOut[]> {
  return (await a.ok<{ items: ItemOut[] }>('add_items', { items: names.map((name) => ({ name, placeId })) })).items;
}

type Meta = { thumbnails: Record<string, string>; covers: Record<string, string> };
const metaOf = (r: CallToolResult): Meta => ({
  thumbnails: (r._meta?.[THUMBNAILS] ?? {}) as Record<string, string>,
  covers: (r._meta?.[COVERS] ?? {}) as Record<string, string>,
});
const sorted = (xs: Iterable<string>) => [...xs].sort();

/** The data URI's bytes, after checking it is a WebP data URI that decodes as WebP. */
async function decodeWebp(uri: string): Promise<Buffer> {
  expect(uri.startsWith(DATA_WEBP)).toBe(true);
  const bytes = Buffer.from(uri.slice(DATA_WEBP.length), 'base64');
  expect((await sharp(bytes).metadata()).format).toBe('webp');
  return bytes;
}

async function okCall(a: InprocAgent, tool: string, args: Record<string, unknown>): Promise<CallToolResult> {
  const r = await a.call(tool, args);
  expect({ tool, isError: r.isError ?? false }).toEqual({ tool, isError: false });
  return r;
}

describe('R18 get_item thumbnails', () => {
  test.each([
    ['modern', () => alice],
    ['legacy', () => legacy],
  ])('R18 %s: two photos → both file ids as WebP data URIs equal to the stored thumbnails', async (_era, agent) => {
    const a = agent();
    const shelf = await place(a, `Two photos ${_era}`);
    const [cam] = await items(a, shelf.id, [`Camera ${_era}`]);
    const ids = [await attachPhoto(a, cam.id, 1), await attachPhoto(a, cam.id, 2)];
    const stored: Record<string, Buffer> = {};
    for (const id of ids) {
      const { thumbnail_key } = await fileKeys(id);
      expect({ id, hasKey: thumbnail_key !== null }).toEqual({ id, hasKey: true });
      stored[id] = readFileSync(blobPath(thumbnail_key as string));
      expect((await sharp(stored[id]).metadata()).format).toBe('webp');
    }

    const { thumbnails } = metaOf(await okCall(a, 'get_item', { itemId: cam.id }));
    expect(sorted(Object.keys(thumbnails))).toEqual(sorted(ids));
    for (const id of ids) {
      const bytes = await decodeWebp(thumbnails[id]);
      expect({ id, equal: bytes.equals(stored[id]) }).toEqual({ id, equal: true });
    }
  });

  test('R18 an item with more than 8 photos → thumbnails of exactly 8 of its photos', async () => {
    const shelf = await place(alice, 'Many photos');
    const [album] = await items(alice, shelf.id, ['Album']);
    const ids: string[] = [];
    for (let i = 0; i < ITEM_PHOTO_CAP + 2; i++) ids.push(await attachPhoto(alice, album.id, 100 + i));

    const { thumbnails } = metaOf(await okCall(alice, 'get_item', { itemId: album.id }));
    const keys = Object.keys(thumbnails);
    expect({ count: keys.length, own: keys.every((k) => ids.includes(k)) }).toEqual({ count: ITEM_PHOTO_CAP, own: true });
    for (const k of keys) await decodeWebp(thumbnails[k]);
  });

  test('R18 an item without photos → no thumbnail entry; a photographed one has its entry', async () => {
    const shelf = await place(alice, 'Mixed shelf');
    const [bare, manual, shot] = await items(alice, shelf.id, ['Bare jar', 'Manual jar', 'Shot jar']);
    const photo = await attachPhoto(alice, shot.id, 7);
    // inferred: only kind photo feeds thumbnails and covers; an image attached as a manual does not.
    await alice.ok('attach_file', { itemId: manual.id, kind: 'manual', base64: await photoB64(8), mimeType: 'image/png' });

    expect(sorted(Object.keys(metaOf(await okCall(alice, 'get_item', { itemId: shot.id })).thumbnails))).toEqual([photo]);
    expect(Object.keys(metaOf(await okCall(alice, 'get_item', { itemId: bare.id })).thumbnails)).toEqual([]);
    expect(Object.keys(metaOf(await okCall(alice, 'get_item', { itemId: manual.id })).thumbnails)).toEqual([]);

    const grid = metaOf(await okCall(alice, 'get_place', { placeId: shelf.id }));
    expect({ covers: grid.covers, thumbnails: sorted(Object.keys(grid.thumbnails)) }).toEqual({
      covers: { [shot.id]: photo },
      thumbnails: [photo],
    });
  });
});

describe('R18 covers: at most the first 24 items', () => {
  let room: PlaceOut;
  const photoOf: Record<string, string> = {};
  beforeAll(async () => {
    room = await place(alice, 'Thirty room');
    const thirty = await items(
      alice,
      room.id,
      Array.from({ length: 30 }, (_, i) => `Thirty ${String(i).padStart(2, '0')}`)
    );
    for (const [i, it] of thirty.entries()) photoOf[it.id] = await attachPhoto(alice, it.id, 200 + i);
  });

  // inferred: "the first 24 items" are the first 24 in the result's `items` order.
  test.each([
    ['get_place', () => ({ placeId: room.id })],
    ['search_items', () => ({ placeId: room.id, limit: 100 })],
  ])('R18 %s over 30 photographed items → exactly 24 covers, the first 24 items, each its photo', async (tool, args) => {
    const r = await okCall(alice, tool, args());
    const listed = (r.structuredContent as { items: ItemOut[] }).items.map((i) => i.id);
    expect(sorted(listed)).toEqual(sorted(Object.keys(photoOf)));
    const { covers, thumbnails } = metaOf(r);
    const first = listed.slice(0, COVER_CAP);
    expect(Object.keys(covers).length).toBe(COVER_CAP);
    expect(covers).toEqual(Object.fromEntries(first.map((id) => [id, photoOf[id]])));
    expect(sorted(Object.keys(thumbnails))).toEqual(sorted(first.map((id) => photoOf[id])));
    for (const id of first) {
      const bytes = await decodeWebp(thumbnails[photoOf[id]]);
      const { thumbnail_key } = await fileKeys(photoOf[id]);
      expect({ id, equal: bytes.equals(readFileSync(blobPath(thumbnail_key as string))) }).toEqual({ id, equal: true });
    }
  });
});

describe('R18 a missing blob is skipped', () => {
  test('R18 a deleted thumbnail blob → the result is unchanged and OK, that entry absent, the others present', async () => {
    const shelf = await place(alice, 'Lost blob shelf');
    const [kept, lost] = await items(alice, shelf.id, ['Kept vase', 'Lost vase']);
    const keptPhoto = await attachPhoto(alice, kept.id, 300);
    const lostPhoto = await attachPhoto(alice, lost.id, 301);
    const lostSecond = await attachPhoto(alice, lost.id, 302);
    const keys = await fileKeys(lostPhoto);
    const blobs = [keys.thumbnail_key, keys.storage_key].map((k) => blobPath(k ?? 'no thumbnail key'));
    expect(blobs.map((p) => existsSync(p))).toEqual([true, true]);

    const before = {
      item: (await okCall(alice, 'get_item', { itemId: lost.id })).structuredContent,
      grid: (await okCall(alice, 'get_place', { placeId: shelf.id })).structuredContent,
    };
    expect(sorted(Object.keys(metaOf(await okCall(alice, 'get_item', { itemId: lost.id })).thumbnails))).toEqual(
      sorted([lostPhoto, lostSecond])
    );

    // The photo's blobs are gone from storage: its thumbnail and, so none can be rebuilt, its original.
    for (const p of blobs) unlinkSync(p);
    expect(blobs.map((p) => existsSync(p))).toEqual([false, false]);

    const item = await okCall(alice, 'get_item', { itemId: lost.id });
    expect(item.structuredContent).toEqual(before.item);
    expect((item.structuredContent as ItemDetail).photos.map((p) => p.id)).toContain(lostPhoto);
    const itemThumbs = metaOf(item).thumbnails;
    expect(sorted(Object.keys(itemThumbs))).toEqual([lostSecond]);
    await decodeWebp(itemThumbs[lostSecond]);

    const grid = await okCall(alice, 'get_place', { placeId: shelf.id });
    expect(grid.structuredContent).toEqual(before.grid);
    const gridThumbs = Object.keys(metaOf(grid).thumbnails);
    expect({ kept: gridThumbs.includes(keptPhoto), lost: gridThumbs.includes(lostPhoto) }).toEqual({
      kept: true,
      lost: false,
    });
  });
});

describe('R18 R2 thumbnails never cross users', () => {
  test("R2 R18 alice's _meta holds only files of her returned items; bob's never appear", async () => {
    const top = await place(alice, 'Iso top');
    const child = await place(alice, 'Iso nook', top.id);
    const [direct] = await items(alice, top.id, ['Iso direct']);
    const [nested] = await items(alice, child.id, ['Iso nested']);
    const directPhoto = await attachPhoto(alice, direct.id, 400);
    // A photographed item one level down: get_place's _meta may cover it only if it is a returned item.
    await attachPhoto(alice, nested.id, 401);

    const bobShelf = await place(bob, 'Iso top');
    const [bobItem] = await items(bob, bobShelf.id, ['Iso direct']);
    const bobPhoto = await attachPhoto(bob, bobItem.id, 402);

    const results: Array<[string, CallToolResult]> = [
      ['get_place', await okCall(alice, 'get_place', { placeId: top.id })],
      ['search_items', await okCall(alice, 'search_items', { query: 'Iso direct', limit: 100 })],
      ['get_item', await okCall(alice, 'get_item', { itemId: direct.id })],
    ];
    for (const [tool, r] of results) {
      const sc = r.structuredContent as { id?: string; items?: ItemOut[]; photos?: Array<{ id: string }> };
      const returnedItems = sc.items ? sc.items.map((i) => i.id) : [sc.id as string];
      const { covers, thumbnails } = metaOf(r);
      expect({
        tool,
        own: directPhoto in thumbnails,
        bob: JSON.stringify(r._meta ?? {}).includes(bobPhoto) || JSON.stringify(r._meta ?? {}).includes(bobItem.id),
        coversReturned: Object.keys(covers).every((id) => returnedItems.includes(id)),
      }).toEqual({ tool, own: true, bob: false, coversReturned: true });
      if (tool !== 'get_item') {
        expect({ tool, thumbnails: sorted(Object.keys(thumbnails)) }).toEqual({
          tool,
          thumbnails: sorted(Object.values(covers)),
        });
      }
    }
    // bob asking for alice's item: NOT_FOUND, and no thumbnail of hers rides along.
    const denied = await bob.call('get_item', { itemId: direct.id });
    expect({
      isError: denied.isError,
      code: (denied.structuredContent as { code?: string }).code,
      leaked: JSON.stringify(denied).includes(directPhoto),
    }).toEqual({ isError: true, code: 'NOT_FOUND', leaked: false });
  });
});

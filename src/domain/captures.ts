import { and, asc, eq, gt, gte, isNull, or, type SQL } from 'drizzle-orm';
import { db } from '@/db/client';
import { captures } from '@/db/schema';
import { getStorageProvider } from '@/lib/storage';
import { sniffMediaType, type SniffedMediaType } from '@/lib/media-type';
import { MAX_FILE_BYTES } from '@/lib/upload-limits';
import { conflict, invalid, notFound } from './errors';
import { withChange, type Row, type Writer } from './change';
import { insertFile, sha256hex, thumbnail, withBlobs, type Blobs } from './files';
import { loadItems } from './items';
import { findPlace, PlaceIndex } from './model';
import type { Actor } from './types';
import * as v from './validate';

/**
 * Captures (R17): photos uploaded through a capture link. An item link adds them as the item's photos;
 * a place link holds them as captures until add_items `captureIds` turns each into an item's photo.
 */

/** Photo types a capture link accepts, judged by magic bytes. */
const PHOTO_TYPES: readonly SniffedMediaType[] = ['image/jpeg', 'image/png', 'image/webp'];
/** Photos one capture request may carry. */
export const MAX_UPLOAD_PHOTOS = 10;
export const MAX_CAPTURE_IDS = 10;
const PAGE = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Photo = { bytes: Uint8Array; filename?: string | null };
export type CaptureTarget = { kind: 'item' | 'place'; id: string; linkId: string };
export type Capture = {
  id: string;
  placeId: string;
  createdAt: Date;
  mimeType: string;
  size: number;
  filename: string | null;
};

type Checked = {
  bytes: Buffer;
  mimeType: SniffedMediaType;
  thumb: Buffer;
  filename: string | null;
};

async function checkPhoto(p: Photo, field: string): Promise<Checked> {
  if (!(p.bytes instanceof Uint8Array) || p.bytes.length === 0) {
    throw invalid(field, `${field} is empty; choose a photo`);
  }
  if (p.bytes.length > MAX_FILE_BYTES) {
    throw invalid(field, `${field} is larger than ${MAX_FILE_BYTES} bytes`);
  }
  const bytes = Buffer.from(p.bytes);
  const mimeType = sniffMediaType(bytes);
  if (!mimeType || !PHOTO_TYPES.includes(mimeType)) {
    throw invalid(field, `${field} is not a JPEG, PNG or WebP photo`);
  }
  const filename = p.filename == null || !p.filename.trim() ? null : v.name(p.filename, field);
  return { bytes, mimeType, thumb: await thumbnail(bytes, field), filename };
}

/** `n` new ids in ascending order, so (createdAt, id) keeps a request's upload order. */
const orderedIds = (n: number) => Array.from({ length: n }, () => crypto.randomUUID()).sort();

/**
 * One capture-link request: every photo is checked before anything is written, then one change adds
 * them to the item, or holds them as captures of the place.
 */
export async function uploadPhotos(
  a: Actor,
  target: CaptureTarget,
  photos: Photo[]
): Promise<{ changeId: string; uploaded: number }> {
  v.actor(a);
  if (!Array.isArray(photos) || photos.length === 0) {
    throw invalid('photo', 'attach at least one photo');
  }
  if (photos.length > MAX_UPLOAD_PHOTOS) {
    throw invalid('photo', `send at most ${MAX_UPLOAD_PHOTOS} photos per request`);
  }
  const checked: Checked[] = [];
  for (const [i, p] of photos.entries()) {
    checked.push(await checkPhoto(p, photos.length === 1 ? 'photo' : `photo ${i + 1}`));
  }
  const count = `${checked.length} photo${checked.length === 1 ? '' : 's'}`;

  const { changeId } = await withBlobs('uploadPhotos', (blobs) =>
    withChange(a, 'uploadPhotos', `Uploaded ${count}`, async (w) => {
      if (target.kind === 'item') {
        const [item] = await loadItems(w, [target.id], 'itemId');
        for (const c of checked) await insertFile(w, blobs, item.id, { kind: 'photo', ...c });
        w.summary = `Uploaded ${count} to ${item.name as string}`;
        return;
      }
      const place = await findPlace(w.tx, a.userId, target.id, 'placeId', 'share');
      const ids = orderedIds(checked.length);
      for (const [i, c] of checked.entries()) {
        const storageKey = `users/${a.userId}/captures/${ids[i]}`;
        const thumbnailKey = `${storageKey}.thumb.webp`;
        await blobs.put(storageKey, c.bytes, c.mimeType);
        await blobs.put(thumbnailKey, c.thumb, 'image/webp');
        await w.insert('capture', {
          id: ids[i],
          placeId: place.row.id,
          linkId: target.linkId,
          storageKey,
          thumbnailKey,
          mimeType: c.mimeType,
          size: c.bytes.length,
          sha256: sha256hex(c.bytes),
          filename: c.filename,
        });
      }
      w.summary = `Uploaded ${count} to ${(await PlaceIndex.load(w.tx, a.userId)).path(place.row.id)}`;
    })
  );
  return { changeId, uploaded: checked.length };
}

const toCapture = (r: typeof captures.$inferSelect): Capture => ({
  id: r.id,
  placeId: r.placeId,
  createdAt: r.createdAt,
  mimeType: r.mimeType,
  size: r.size,
  filename: r.filename,
});

const encodeCursor = (c: Capture) =>
  Buffer.from(`${c.createdAt.getTime()}.${c.id}`).toString('base64url');

function decodeCursor(raw: unknown): { at: Date; id: string } {
  const m =
    typeof raw === 'string'
      ? /^(\d{1,15})\.([0-9a-f-]{36})$/.exec(Buffer.from(raw, 'base64url').toString())
      : null;
  if (!m || !UUID.test(m[2])) {
    throw invalid('cursor', 'cursor must be a nextCursor from an earlier page');
  }
  return { at: new Date(Number(m[1])), id: m[2] };
}

/** Unprocessed captures of one place of the user, oldest first (upload order within a request). */
export async function listCaptures(
  userId: string,
  q: { placeId: string; since?: string; cursor?: string }
): Promise<{ captures: Capture[]; nextCursor?: string }> {
  const input = v.record(q, 'query');
  v.onlyKeys(input, ['placeId', 'since', 'cursor'], '');
  const where: SQL[] = [
    eq(captures.userId, userId),
    isNull(captures.processedAt),
    isNull(captures.deletedAt),
  ];
  if (input.since !== undefined) {
    const since = typeof input.since === 'string' ? new Date(input.since) : new Date(NaN);
    if (Number.isNaN(since.getTime())) throw invalid('since', 'since must be an ISO 8601 instant');
    where.push(gte(captures.createdAt, since));
  }
  if (input.cursor !== undefined) {
    const c = decodeCursor(input.cursor);
    where.push(
      or(
        gt(captures.createdAt, c.at),
        and(eq(captures.createdAt, c.at), gt(captures.id, c.id))
      ) as SQL
    );
  }
  const place = await findPlace(db, userId, input.placeId, 'placeId');
  where.push(eq(captures.placeId, place.row.id));
  const rows = await db
    .select()
    .from(captures)
    .where(and(...where))
    .orderBy(asc(captures.createdAt), asc(captures.id))
    .limit(PAGE + 1);
  const out = rows.slice(0, PAGE).map(toCapture);
  return rows.length > PAGE
    ? { captures: out, nextCursor: encodeCursor(out[PAGE - 1]) }
    : { captures: out };
}

/** A live capture's bytes (processed or not), for analysis; NOT_FOUND otherwise (R2). */
export async function captureBytes(
  userId: string,
  captureId: unknown
): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const id = v.idOrNotFound(captureId, 'captureId');
  const [row] = await db
    .select({ storageKey: captures.storageKey, mimeType: captures.mimeType })
    .from(captures)
    .where(and(eq(captures.id, id), eq(captures.userId, userId), isNull(captures.deletedAt)));
  if (!row) throw notFound('captureId');
  const bytes = await (await getStorageProvider()).read(row.storageKey);
  return { bytes: new Uint8Array(bytes), mimeType: row.mimeType };
}

/** An add_items entry's `captureIds`: 1 to 10 capture UUIDs, lower-cased; undefined when absent. */
export function captureIdsOf(raw: unknown, field: string): string[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_CAPTURE_IDS) {
    throw invalid(field, `${field} must hold 1 to ${MAX_CAPTURE_IDS} capture IDs`);
  }
  return raw.map((id, j) => {
    if (typeof id !== 'string' || !UUID.test(id)) {
      throw invalid(`${field}.${j}`, `${field}.${j} must be a capture ID from list_captures`);
    }
    return id.toLowerCase();
  });
}

/** Refuses a capture named twice in one call: it can become only one item. */
export function noRepeatedCaptures(lists: Array<{ ids?: string[]; field: string }>) {
  const seen = new Set<string>();
  for (const { ids, field } of lists) {
    for (const id of ids ?? []) {
      if (seen.has(id)) throw invalid(field, `${field} names a capture already used in this call`);
      seen.add(id);
    }
  }
}

/**
 * Locks every named capture of the user: NOT_FOUND if any is absent, deleted or foreign; CONFLICT if
 * any already became an item.
 */
export async function lockCaptures(
  w: Writer,
  lists: Array<{ ids?: string[]; field: string }>
): Promise<Map<string, Row>> {
  const all = lists.flatMap((l) => l.ids ?? []);
  const rows = new Map((await w.lock('capture', [...all].sort())).map((r) => [r.id, r]));
  for (const { ids, field } of lists) {
    if ((ids ?? []).some((id) => !rows.has(id))) throw notFound(field);
  }
  for (const { ids, field } of lists) {
    if ((ids ?? []).some((id) => (rows.get(id) as Row).processedAt !== null)) {
      throw conflict(`${field} names a capture that is already an item's photo`, field);
    }
  }
  return rows;
}

/** Copies each capture's bytes to a photo of `itemId` and marks the capture processed, in the change. */
export async function captureToPhotos(w: Writer, blobs: Blobs, itemId: string, rows: Row[]) {
  for (const row of rows) {
    const bytes = await blobs.storage.read(row.storageKey as string);
    const thumbKey = row.thumbnailKey as string | null;
    await insertFile(w, blobs, itemId, {
      kind: 'photo',
      bytes,
      mimeType: row.mimeType as string,
      thumb: thumbKey ? await blobs.storage.read(thumbKey) : null,
      filename: row.filename as string | null,
    });
    await w.update('capture', row, { processedAt: w.at, itemId });
  }
}

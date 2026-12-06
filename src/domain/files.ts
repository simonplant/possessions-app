import { MAX_FILE_BYTES } from '@/lib/upload-limits';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { FILE_KINDS, type FileKind, type ItemFileRow } from '@/db/schema/item-files';
import { getStorageProvider, type StorageProvider } from '@/lib/storage';
import { logError } from '@/lib/error-logger';
import { sniffMediaType, type SniffedMediaType } from '@/lib/media-type';
import { invalid } from './errors';
import { withChange, type Row, type Writer } from './change';
import { loadItems } from './items';
import { toItemFile } from './model';
import type { Actor, ItemFile } from './types';
import * as v from './validate';

const THUMBNAIL_PX = 320;

/** The types attachFile stores (R7): JPEG, PNG, WebP, PDF. */
const ACCEPTED: readonly SniffedMediaType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];

function detectMediaType(b: Uint8Array): SniffedMediaType | null {
  const t = sniffMediaType(b);
  return t && ACCEPTED.includes(t) ? t : null;
}

const isImage = (mime: string) => mime.startsWith('image/');

export async function thumbnail(bytes: Buffer, field = 'bytes'): Promise<Buffer> {
  try {
    return await sharp(bytes, { failOn: 'error' })
      .rotate()
      .resize(THUMBNAIL_PX, THUMBNAIL_PX, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer();
  } catch {
    throw invalid(field, 'the image could not be decoded to make a thumbnail');
  }
}

export const sha256hex = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** Blobs written during one change, removed again when the change rolls back. */
export class Blobs {
  private written: string[] = [];

  constructor(readonly storage: StorageProvider) {}

  async put(key: string, bytes: Buffer, contentType: string) {
    await this.storage.upload(key, bytes, { contentType });
    this.written.push(key);
  }

  async discard(context: string) {
    for (const key of this.written) {
      await this.storage
        .delete(key)
        .catch((e: unknown) => logError(e, { userAction: `${context}: remove orphaned upload` }));
    }
  }
}

/** Runs `fn` with a blob batch; a throw deletes every blob it wrote, then rethrows. */
export async function withBlobs<T>(context: string, fn: (b: Blobs) => Promise<T>): Promise<T> {
  const blobs = new Blobs(await getStorageProvider());
  try {
    return await fn(blobs);
  } catch (error) {
    await blobs.discard(context);
    throw error;
  }
}

export type StoredFile = {
  kind: FileKind;
  bytes: Buffer;
  mimeType: string;
  thumb: Buffer | null;
  filename: string | null;
};

/** Stores a file's bytes (and thumbnail) under the item and writes its `file` row in the change. */
export async function insertFile(
  w: Writer,
  blobs: Blobs,
  itemId: string,
  f: StoredFile
): Promise<Row> {
  const id = crypto.randomUUID();
  const storageKey = `users/${w.userId}/items/${itemId}/${id}`;
  await blobs.put(storageKey, f.bytes, f.mimeType);
  let thumbnailKey: string | null = null;
  if (f.thumb) {
    thumbnailKey = `${storageKey}.thumb.webp`;
    await blobs.put(thumbnailKey, f.thumb, 'image/webp');
  }
  return w.insert('file', {
    id,
    itemId,
    kind: f.kind,
    storageKey,
    thumbnailKey,
    mimeType: f.mimeType,
    size: f.bytes.length,
    sha256: sha256hex(f.bytes),
    filename: f.filename,
  });
}

export async function attachFile(
  a: Actor,
  itemId: string,
  f: { kind: FileKind; bytes: Uint8Array; mimeType: string; filename?: string }
): Promise<{ changeId: string; file: ItemFile }> {
  v.actor(a);
  const input = v.record(f, 'file');
  v.onlyKeys(input, ['kind', 'bytes', 'mimeType', 'filename'], '');
  const kind = v.oneOf(input.kind, FILE_KINDS, 'kind');
  if (!(input.bytes instanceof Uint8Array) || input.bytes.length === 0) {
    throw invalid('bytes', 'bytes must be a non-empty byte array');
  }
  if (input.bytes.length > MAX_FILE_BYTES) {
    throw invalid('bytes', `files are limited to ${MAX_FILE_BYTES} bytes`);
  }
  if (!ACCEPTED.includes(input.mimeType as SniffedMediaType)) {
    throw invalid('mimeType', 'supported types are JPEG, PNG, WebP and PDF');
  }
  const bytes = Buffer.from(input.bytes);
  const detected = detectMediaType(bytes);
  if (!detected) throw invalid('bytes', 'supported types are JPEG, PNG, WebP and PDF');
  if (input.mimeType !== detected) {
    throw invalid('mimeType', `mimeType does not match the file's content (${detected})`);
  }
  if (kind === 'photo' && !isImage(detected)) throw invalid('kind', 'a photo must be an image');
  const filename = input.filename == null ? null : v.name(input.filename, 'filename');
  const thumb = isImage(detected) ? await thumbnail(bytes) : null;

  return withBlobs('attachFile', async (blobs) => {
    const { changeId, result } = await withChange(
      a,
      'attachFile',
      `Attached ${kind}`,
      async (w) => {
        const [item] = await loadItems(w, [itemId], 'itemId');
        const row = await insertFile(w, blobs, item.id, {
          kind,
          bytes,
          mimeType: detected,
          thumb,
          filename,
        });
        w.summary = `Attached ${kind} to ${item.name as string}`;
        return toItemFile(row as unknown as ItemFileRow);
      }
    );
    return { changeId, file: result };
  });
}

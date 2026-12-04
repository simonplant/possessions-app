import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { FILE_KINDS, type FileKind, type ItemFileRow } from '@/db/schema/item-files';
import { getStorageProvider } from '@/lib/storage';
import { logError } from '@/lib/error-logger';
import { invalid } from './errors';
import { withChange } from './change';
import { loadItems } from './items';
import { toItemFile } from './model';
import type { Actor, ItemFile } from './types';
import * as v from './validate';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const THUMBNAIL_PX = 320;

const startsWith = (b: Uint8Array, sig: number[], at = 0) =>
  b.length >= at + sig.length && sig.every((x, i) => b[at + i] === x);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const HEIF_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'];

/** The media type the bytes actually are, by magic number; null for anything unsupported. */
export function detectMediaType(b: Uint8Array): string | null {
  if (startsWith(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(b, ascii('RIFF')) && startsWith(b, ascii('WEBP'), 8)) return 'image/webp';
  if (startsWith(b, ascii('ftyp'), 4)) {
    const brand = String.fromCharCode(...b.subarray(8, 12));
    if (HEIF_BRANDS.includes(brand)) return 'image/heic';
  }
  if (startsWith(b, ascii('%PDF-'))) return 'application/pdf';
  return null;
}

const isImage = (mime: string) => mime.startsWith('image/');

async function thumbnail(bytes: Buffer): Promise<Buffer> {
  try {
    return await sharp(bytes, { failOn: 'error' })
      .rotate()
      .resize(THUMBNAIL_PX, THUMBNAIL_PX, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer();
  } catch {
    throw invalid('bytes', 'the image could not be decoded to make a thumbnail');
  }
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
  const bytes = Buffer.from(input.bytes);
  const detected = detectMediaType(bytes);
  if (!detected) throw invalid('bytes', 'supported types are JPEG, PNG, WebP, HEIC and PDF');
  if (input.mimeType !== detected) {
    throw invalid('mimeType', `mimeType does not match the file's content (${detected})`);
  }
  if (kind === 'photo' && !isImage(detected)) throw invalid('kind', 'a photo must be an image');
  const filename = v.text(input.filename, 'filename', 255) ?? null;
  const thumb = isImage(detected) ? await thumbnail(bytes) : null;

  const storage = await getStorageProvider();
  const written: string[] = [];
  try {
    const { changeId, result } = await withChange(a, 'attachFile', `Attached ${kind}`, async (w) => {
      const [item] = await loadItems(w, [itemId], 'itemId');
      const id = crypto.randomUUID();
      const storageKey = `users/${a.userId}/items/${item.id}/${id}`;
      await storage.upload(storageKey, bytes, { contentType: detected });
      written.push(storageKey);
      let thumbnailKey: string | null = null;
      if (thumb) {
        thumbnailKey = `${storageKey}.thumb.webp`;
        await storage.upload(thumbnailKey, thumb, { contentType: 'image/webp' });
        written.push(thumbnailKey);
      }
      const row = await w.insert('file', {
        id,
        itemId: item.id,
        kind,
        storageKey,
        thumbnailKey,
        mimeType: detected,
        size: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        filename,
      });
      w.summary = `Attached ${kind} to ${item.name as string}`;
      return toItemFile(row as unknown as ItemFileRow);
    });
    return { changeId, file: result };
  } catch (error) {
    for (const key of written) {
      await storage.delete(key).catch((e: unknown) =>
        logError(e, { userAction: 'attachFile: remove orphaned upload' })
      );
    }
    throw error;
  }
}

import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { withTestSql } from './sql';

/**
 * View links, capture links and captures (intent/mcp-core/plan-w6.md). Rows are read with raw SQL on the
 * plan's column names (Schema, migration 0004_links); no test imports the unbuilt schema module.
 */

export const VIEW_TTL_DEFAULT = 86_400;
export const CAPTURE_TTL_DEFAULT = 3_600;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export type ViewKind = 'place' | 'item' | 'search' | 'activity';
export type ViewLinkOut = { url: string; view: ViewKind; expiresAt: string };
export type CaptureLinkOut = {
  url: string;
  target: { kind: 'item' | 'place'; id: string; name: string; path: string };
  expiresAt: string;
};
export type CaptureOut = {
  id: string;
  placeId: string;
  createdAt: string;
  mimeType: string;
  size: number;
  filename: string | null;
};
export type CapturesPage = { captures: CaptureOut[]; nextCursor?: string | null };
export type UploadOut = { data: { uploaded: number; changeId: string } };

/** The token: the last path segment of a link URL. */
export const tokenOf = (url: string) => new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '';

/** plan-w6.md, Tokens: `vl_` / `cl_` + 32 random bytes, base64url (43 characters). */
export const VIEW_TOKEN = /^vl_[A-Za-z0-9_-]{43}$/;
export const CAPTURE_TOKEN = /^cl_[A-Za-z0-9_-]{43}$/;
/** A well-formed token no link was ever issued for. */
export const unknownToken = (prefix: 'vl_' | 'cl_') =>
  `${prefix}${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url')}`;

export const sha256hex = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');

/** Whether `iso` is `ttlSeconds` after `t0` (ms), within 5 s (plan-w6.md, Tests: R16 link). */
export const expiresAfter = (iso: string, t0: number, ttlSeconds: number) =>
  Math.abs(Date.parse(iso) - (t0 + ttlSeconds * 1000)) <= 5000;

// ---- Images ---------------------------------------------------------------------------------------

type Rgb = { r: number; g: number; b: number };
const canvas = (c: Rgb) => sharp({ create: { width: 8, height: 8, channels: 3, background: c } });

/** Real, decodable images; a distinct colour gives distinct bytes. */
export const png = async (c: Rgb = { r: 200, g: 30, b: 30 }) => new Uint8Array(await canvas(c).png().toBuffer());
export const jpeg = async (c: Rgb = { r: 30, g: 30, b: 200 }) => new Uint8Array(await canvas(c).jpeg().toBuffer());
export const webp = async (c: Rgb = { r: 30, g: 200, b: 30 }) => new Uint8Array(await canvas(c).webp().toBuffer());
/** 1×1 GIF: a real image of a type the upload does not accept (jpeg, png, webp, heic only). */
export const GIF = Uint8Array.from(
  Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')
);
export const TEXT = Uint8Array.from(Buffer.from('just some text, no magic number', 'utf8'));

/** A real PNG's bytes followed by zeros up to `size`. */
export async function pngOfSize(size: number): Promise<Uint8Array> {
  const head = await png();
  const out = new Uint8Array(size);
  out.set(head.subarray(0, Math.min(head.length, size)));
  return out;
}

export type Photo = { bytes: Uint8Array; type: string; name: string };

/** The multipart body of an upload: one `photo` field per file (plan-w6.md, Web). */
export function photoForm(photos: Photo[], extra: Record<string, string> = {}): FormData {
  const fd = new FormData();
  for (const p of photos) fd.append('photo', new Blob([Buffer.from(p.bytes)], { type: p.type }), p.name);
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  return fd;
}

// ---- Rows ---------------------------------------------------------------------------------------

export type ViewLinkRow = {
  id: string;
  token_hash: string;
  view: string;
  target_id: string | null;
  query: string | null;
  principal_id: string;
  client_name: string;
  expires_at: Date;
  revoked_at: Date | null;
};
export type CaptureLinkRow = {
  id: string;
  token_hash: string;
  target_kind: string;
  target_id: string;
  principal_id: string;
  client_name: string;
  expires_at: Date;
};
export type CaptureRow = {
  id: string;
  place_id: string;
  link_id: string | null;
  storage_key: string;
  thumbnail_key: string | null;
  processed_at: Date | null;
  item_id: string | null;
};

/**
 * The user's view links, oldest first. `expires_ms` is expires_at as epoch ms read in the database, so a
 * zone-less timestamp written as UTC is not shifted by the test host's zone.
 */
export const viewLinkRows = (userId: string) =>
  withTestSql(
    (sql) => sql<Array<ViewLinkRow & { expires_ms: number }>>`
      select *, (extract(epoch from expires_at) * 1000)::float8 as expires_ms
      from view_links where user_id = ${userId} order by created_at, id`
  );
export const captureLinkRows = (userId: string) =>
  withTestSql(
    (sql) => sql<Array<CaptureLinkRow & { expires_ms: number }>>`
      select *, (extract(epoch from expires_at) * 1000)::float8 as expires_ms
      from capture_links where user_id = ${userId} order by created_at, id`
  );
export const captureRows = (userId: string) =>
  withTestSql((sql) => sql<CaptureRow[]>`select * from captures where user_id = ${userId} order by created_at, id`);

/** The user's newest link row of a kind: the one a just-made call created. */
export async function newestViewLink(userId: string): Promise<ViewLinkRow & { expires_ms: number }> {
  const rows = await viewLinkRows(userId);
  const row = rows.at(-1);
  if (!row) throw new Error(`no view_links row for ${userId}`);
  return row;
}
export async function newestCaptureLink(userId: string): Promise<CaptureLinkRow & { expires_ms: number }> {
  const rows = await captureLinkRows(userId);
  const row = rows.at(-1);
  if (!row) throw new Error(`no capture_links row for ${userId}`);
  return row;
}

/** Moves a link's expiry a day into the past (the R16 / R17 expiry row edit). */
export const expireViewLink = (id: string) =>
  withTestSql((sql) => sql`update view_links set expires_at = now() - interval '1 day' where id = ${id}`);
export const expireCaptureLink = (id: string) =>
  withTestSql((sql) => sql`update capture_links set expires_at = now() - interval '1 day' where id = ${id}`);

/** Every row of the three tables for the user, as JSON text (R23: no raw token anywhere). */
export const linkRowsText = (userId: string) =>
  withTestSql(async (sql) => {
    const out: string[] = [];
    for (const table of ['view_links', 'capture_links', 'captures']) {
      const rows = await sql<{ t: string }[]>`
        select row_to_json(x)::text as t from ${sql(table)} x where x.user_id = ${userId}`;
      out.push(...rows.map((r) => r.t));
    }
    return out.join('\n');
  });

export const linkRowCounts = (userId: string) =>
  withTestSql(async (sql) => {
    const [r] = await sql<{ view_links: number; capture_links: number; captures: number }[]>`
      select (select count(*)::int from view_links where user_id = ${userId}) as view_links,
             (select count(*)::int from capture_links where user_id = ${userId}) as capture_links,
             (select count(*)::int from captures where user_id = ${userId}) as captures`;
    return r;
  });

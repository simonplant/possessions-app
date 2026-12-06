import { and, desc, eq, gt, inArray, isNull, lt } from 'drizzle-orm';
import { db } from '@/db/client';
import {
  captureLinks,
  itemFiles,
  items,
  viewLinks,
  type CaptureLinkRow,
  type CaptureTargetKind,
  type ViewKind,
  type ViewLinkRow,
} from '@/db/schema';
import { getItem } from '@/domain';
import { DomainError, invalid, notFound } from '@/domain/errors';
import { findPlace, PlaceIndex } from '@/domain/model';
import { now } from '@/lib/clock';
import { appUrl } from '@/mcp/present';
import { secret, sha256hex } from '@/services/oauth/authorize';

/**
 * View links (R16) and capture links (R17): bearer URLs `<APP_URL>/v/vl_…` and `<APP_URL>/capture/cl_…`.
 * Only the token's SHA-256 is stored (R23); callers log link ids, never tokens.
 */

export const VIEW_TTL_DEFAULT = 86_400;
export const CAPTURE_TTL_DEFAULT = 3_600;
const MIN_TTL = 60;
const VIEW_TOKEN = /^vl_[A-Za-z0-9_-]{43}$/;
const CAPTURE_TOKEN = /^cl_[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An integer number of seconds ≥ 60, else `fallback`. */
export function ttlSeconds(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return raw?.trim() && Number.isInteger(n) && n >= MIN_TTL ? n : fallback;
}
export const viewLinkTtlSeconds = () =>
  ttlSeconds(process.env.VIEW_LINK_TTL_SECONDS, VIEW_TTL_DEFAULT);
export const captureLinkTtlSeconds = () =>
  ttlSeconds(process.env.CAPTURE_LINK_TTL_SECONDS, CAPTURE_TTL_DEFAULT);

/** Who asks for a link: the MCP principal. */
export type Creator = { userId: string; principalId: string; clientName: string };

export type ViewRequest = { view: ViewKind; id?: string; query?: string };

async function liveItemId(userId: string, id: string, field: string): Promise<string> {
  const [row] = await db
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.id, id.toLowerCase()), eq(items.userId, userId), isNull(items.deletedAt)));
  if (!row) throw notFound(field);
  return row.id;
}

const noArg = (r: ViewRequest, field: 'id' | 'query') => {
  if (r[field] !== undefined) throw invalid(field, `${field} is not used by a ${r.view} view`);
};
const needArg = (r: ViewRequest, field: 'id' | 'query') => {
  if (!r[field]?.trim()) throw invalid(field, `${field} is required for a ${r.view} view`);
  return r[field] as string;
};

/** The one target a view shows; NOT_FOUND unless it is a live place or item of the user (R2). */
async function viewTarget(userId: string, r: ViewRequest) {
  switch (r.view) {
    case 'place':
      noArg(r, 'query');
      return { targetId: (await findPlace(db, userId, needArg(r, 'id'), 'id')).row.id, query: null };
    case 'item':
      noArg(r, 'query');
      return { targetId: await liveItemId(userId, needArg(r, 'id'), 'id'), query: null };
    case 'search':
      noArg(r, 'id');
      return { targetId: null, query: needArg(r, 'query') };
    case 'activity':
      noArg(r, 'id');
      noArg(r, 'query');
      return { targetId: null, query: null };
  }
}

const expiry = (at: Date, ttl: number) => new Date(at.getTime() + ttl * 1000);

export async function createViewLink(c: Creator, r: ViewRequest) {
  const target = await viewTarget(c.userId, r);
  const token = `vl_${secret()}`;
  const at = now();
  const expiresAt = expiry(at, viewLinkTtlSeconds());
  await db.delete(viewLinks).where(lt(viewLinks.expiresAt, at));
  const [row] = await db
    .insert(viewLinks)
    .values({
      tokenHash: sha256hex(token),
      userId: c.userId,
      view: r.view,
      ...target,
      principalId: c.principalId,
      clientName: c.clientName,
      expiresAt,
      createdAt: at,
    })
    .returning({ id: viewLinks.id });
  return { id: row.id, url: `${appUrl()}/v/${token}`, view: r.view, expiresAt };
}

export type CaptureTarget = { kind: CaptureTargetKind; id: string; name: string; path: string };

/** A live item or place of the user, with its name and path; NOT_FOUND otherwise (R2). */
async function captureTarget(userId: string, kind: CaptureTargetKind, id: string): Promise<CaptureTarget> {
  if (kind === 'item') {
    const item = await getItem(userId, id);
    return { kind, id: item.id, name: item.name, path: item.path };
  }
  const p = await findPlace(db, userId, id, 'placeId');
  const place = (await PlaceIndex.load(db, userId)).place(p.row.id);
  return { kind, id: place.id, name: place.name, path: place.path };
}

export async function createCaptureLink(c: Creator, r: { itemId?: string; placeId?: string }) {
  if ((r.itemId === undefined) === (r.placeId === undefined)) {
    throw invalid('itemId', 'give exactly one of itemId or placeId');
  }
  const target =
    r.itemId !== undefined
      ? await captureTarget(c.userId, 'item', r.itemId)
      : await captureTarget(c.userId, 'place', r.placeId as string);
  const token = `cl_${secret()}`;
  const at = now();
  const expiresAt = expiry(at, captureLinkTtlSeconds());
  await db.delete(captureLinks).where(lt(captureLinks.expiresAt, at));
  const [row] = await db
    .insert(captureLinks)
    .values({
      tokenHash: sha256hex(token),
      userId: c.userId,
      targetKind: target.kind,
      targetId: target.id,
      principalId: c.principalId,
      clientName: c.clientName,
      expiresAt,
      createdAt: at,
    })
    .returning({ id: captureLinks.id });
  return { id: row.id, url: `${appUrl()}/capture/${token}`, target, expiresAt };
}

/** A live view link (not revoked, not expired) for a token; null for anything else. */
export async function resolveViewLink(token: string): Promise<ViewLinkRow | null> {
  if (!VIEW_TOKEN.test(token)) return null;
  const [row] = await db
    .select()
    .from(viewLinks)
    .where(
      and(
        eq(viewLinks.tokenHash, sha256hex(token)),
        isNull(viewLinks.revokedAt),
        gt(viewLinks.expiresAt, now())
      )
    );
  return row ?? null;
}

/** A live capture link for a token; null for anything else. */
export async function resolveCaptureLink(token: string): Promise<CaptureLinkRow | null> {
  if (!CAPTURE_TOKEN.test(token)) return null;
  const [row] = await db
    .select()
    .from(captureLinks)
    .where(and(eq(captureLinks.tokenHash, sha256hex(token)), gt(captureLinks.expiresAt, now())));
  return row ?? null;
}

/** The capture link's target as it stands now; null once the item or place is gone. */
export async function captureLinkTarget(link: CaptureLinkRow): Promise<CaptureTarget | null> {
  try {
    return await captureTarget(link.userId, link.targetKind, link.targetId);
  } catch (e) {
    if (e instanceof DomainError && e.code === 'NOT_FOUND') return null;
    throw e;
  }
}

export type ViewFile = { storageKey: string; thumbnailKey: string | null; mimeType: string };

/**
 * A live file the view shows: one of the item view's item, or of an item at or beneath the place
 * view's place. Search and activity views show no files. Null for anything else.
 */
export async function viewFile(link: ViewLinkRow, fileId: string): Promise<ViewFile | null> {
  if (!link.targetId || !UUID.test(fileId)) return null;
  const [f] = await db
    .select({
      storageKey: itemFiles.storageKey,
      thumbnailKey: itemFiles.thumbnailKey,
      mimeType: itemFiles.mimeType,
      itemId: items.id,
      location: items.currentLocationId,
      area: items.currentAreaId,
      container: items.currentContainerId,
    })
    .from(itemFiles)
    .innerJoin(items, eq(items.id, itemFiles.itemId))
    .where(
      and(
        eq(itemFiles.id, fileId.toLowerCase()),
        eq(itemFiles.userId, link.userId),
        isNull(itemFiles.deletedAt),
        isNull(items.deletedAt)
      )
    );
  if (!f) return null;
  const shown =
    link.view === 'item'
      ? f.itemId === link.targetId
      : [f.location, f.area, f.container].includes(link.targetId);
  return shown ? { storageKey: f.storageKey, thumbnailKey: f.thumbnailKey, mimeType: f.mimeType } : null;
}

/** The user's live view links for Settings, newest first, each with a label for its target. */
export async function listViewLinks(userId: string) {
  const at = now();
  const rows = await db
    .select()
    .from(viewLinks)
    .where(
      and(eq(viewLinks.userId, userId), isNull(viewLinks.revokedAt), gt(viewLinks.expiresAt, at))
    )
    .orderBy(desc(viewLinks.createdAt), desc(viewLinks.id));
  const itemIds = rows.flatMap((r) => (r.view === 'item' && r.targetId ? [r.targetId] : []));
  const [idx, named] = await Promise.all([
    PlaceIndex.load(db, userId),
    itemIds.length
      ? db
          .select({ id: items.id, name: items.name })
          .from(items)
          .where(and(eq(items.userId, userId), inArray(items.id, itemIds), isNull(items.deletedAt)))
      : Promise.resolve([]),
  ]);
  const itemName = new Map(named.map((i) => [i.id, i.name]));
  const target = (r: ViewLinkRow) => {
    if (r.view === 'place') return idx.byId.has(r.targetId as string) ? idx.path(r.targetId) : 'a deleted place';
    if (r.view === 'item') return itemName.get(r.targetId as string) ?? 'a deleted item';
    if (r.view === 'search') return `“${r.query}”`;
    return 'every change';
  };
  return rows.map((r) => ({
    id: r.id,
    view: r.view,
    target: target(r),
    clientName: r.clientName,
    createdAt: r.createdAt,
    expiresAt: r.expiresAt,
  }));
}

/** Revokes one view link of the user; false if the user has none with that id. */
export async function revokeViewLink(userId: string, id: string): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const mine = and(eq(viewLinks.id, id.toLowerCase()), eq(viewLinks.userId, userId));
  const [row] = await db.select({ revokedAt: viewLinks.revokedAt }).from(viewLinks).where(mine);
  if (!row) return false;
  if (!row.revokedAt) await db.update(viewLinks).set({ revokedAt: now() }).where(mine);
  return true;
}

/** Revokes every view link of the user; the count newly revoked. */
export async function revokeAllViewLinks(userId: string): Promise<number> {
  const rows = await db
    .update(viewLinks)
    .set({ revokedAt: now() })
    .where(and(eq(viewLinks.userId, userId), isNull(viewLinks.revokedAt)))
    .returning({ id: viewLinks.id });
  return rows.length;
}

/** Headers every token response carries (R23). */
export const TOKEN_HEADERS = {
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex',
} as const;

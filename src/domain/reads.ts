import {
  and,
  asc,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { db } from '@/db/client';
import { captures, changeRows, changes, itemFiles, items } from '@/db/schema';
import type { Item as ItemRow } from '@/db/schema/items';
import { invalid, notFound } from './errors';
import { fileUrl, findPlace, PlaceIndex, toItem, toItemFile, byName } from './model';
import type { Change, HistoryQuery, Item, ItemFile, Place, PlaceTree } from './types';
import * as v from './validate';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

async function liveItem(userId: string, itemId: unknown): Promise<ItemRow> {
  const id = v.idOrNotFound(itemId, 'itemId');
  const [row] = await db
    .select()
    .from(items)
    .where(and(eq(items.id, id), eq(items.userId, userId), isNull(items.deletedAt)));
  if (!row) throw notFound('itemId');
  return row;
}

export async function getItem(
  userId: string,
  itemId: string
): Promise<Item & { path: string; files: ItemFile[] }> {
  const row = await liveItem(userId, itemId);
  const [idx, files] = await Promise.all([
    PlaceIndex.load(db, userId),
    db
      .select()
      .from(itemFiles)
      .where(
        and(eq(itemFiles.itemId, row.id), eq(itemFiles.userId, userId), isNull(itemFiles.deletedAt))
      )
      .orderBy(asc(itemFiles.createdAt), asc(itemFiles.id)),
  ]);
  return { ...toItem(row, idx), files: files.map(toItemFile) };
}

/** Each item's oldest live photo with a thumbnail, as its thumbnail URL; items without one are absent. */
export async function coverPhotos(userId: string, itemIds: string[]): Promise<Map<string, string>> {
  const ids = await coverPhotoIds(userId, itemIds);
  return new Map([...ids].map(([itemId, fileId]) => [itemId, `${fileUrl(fileId)}?thumbnail=1`]));
}

/** Each item's oldest live photo with a thumbnail, as its file id; items without one are absent. */
export async function coverPhotoIds(
  userId: string,
  itemIds: string[]
): Promise<Map<string, string>> {
  if (!itemIds.length) return new Map();
  const rows = await db
    .select({ id: itemFiles.id, itemId: itemFiles.itemId })
    .from(itemFiles)
    .where(
      and(
        eq(itemFiles.userId, userId),
        inArray(itemFiles.itemId, itemIds),
        eq(itemFiles.kind, 'photo'),
        isNull(itemFiles.deletedAt),
        isNotNull(itemFiles.thumbnailKey)
      )
    )
    .orderBy(asc(itemFiles.createdAt), asc(itemFiles.id));
  const out = new Map<string, string>();
  for (const r of rows) {
    if (!out.has(r.itemId)) out.set(r.itemId, r.id);
  }
  return out;
}

/** Thumbnail storage keys of the user's live photos among `fileIds`; others are absent. */
export async function photoThumbnailKeys(
  userId: string,
  fileIds: string[]
): Promise<Map<string, string>> {
  if (!fileIds.length) return new Map();
  const rows = await db
    .select({ id: itemFiles.id, key: itemFiles.thumbnailKey })
    .from(itemFiles)
    .where(
      and(
        eq(itemFiles.userId, userId),
        inArray(itemFiles.id, fileIds),
        eq(itemFiles.kind, 'photo'),
        isNull(itemFiles.deletedAt),
        isNotNull(itemFiles.thumbnailKey)
      )
    );
  return new Map(rows.map((r) => [r.id, r.key as string]));
}

const liveItems = (userId: string) => and(eq(items.userId, userId), isNull(items.deletedAt));

export async function getPlace(
  userId: string,
  placeId: string
): Promise<{ place: Place; children: Place[]; items: Item[] }> {
  const p = await findPlace(db, userId, placeId, 'placeId');
  const directly =
    p.kind === 'location'
      ? and(eq(items.currentLocationId, p.row.id), isNull(items.currentAreaId))
      : p.kind === 'area'
        ? and(eq(items.currentAreaId, p.row.id), isNull(items.currentContainerId))
        : eq(items.currentContainerId, p.row.id);
  const [idx, rows] = await Promise.all([
    PlaceIndex.load(db, userId),
    db
      .select()
      .from(items)
      .where(and(liveItems(userId), directly)),
  ]);
  return {
    place: idx.place(p.row.id),
    children: idx.children(p.row.id),
    items: rows.map((r) => toItem(r, idx)).sort(byName),
  };
}

/** Locations › areas › containers; itemCount counts every live item at or beneath a place. */
export async function listPlaces(userId: string): Promise<PlaceTree> {
  const [idx, rows] = await Promise.all([
    PlaceIndex.load(db, userId),
    db
      .select({
        currentLocationId: items.currentLocationId,
        currentAreaId: items.currentAreaId,
        currentContainerId: items.currentContainerId,
      })
      .from(items)
      .where(liveItems(userId)),
  ]);
  const counts = new Map<string, number>();
  for (const r of rows) {
    for (const id of [r.currentLocationId, r.currentAreaId, r.currentContainerId]) {
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  const build = (parentId: string | null): PlaceTree =>
    (parentId === null
      ? [...idx.byId.values()].filter((p) => p.kind === 'location').map((p) => idx.place(p.row.id))
      : idx.children(parentId)
    )
      .sort(byName)
      .map((place) => ({
        ...place,
        itemCount: counts.get(place.id) ?? 0,
        children: build(place.id),
      }));
  return build(null);
}

export type InventorySummary = {
  itemCount: number;
  totalValue: number;
  byState: Array<{ state: ItemRow['state']; count: number }>;
  byCategory: Array<{ category: string | null; count: number }>;
  byLocation: Array<{ locationId: string | null; name: string | null; count: number }>;
};

/** Live items only; totalValue = Σ value × quantity over items with a value. Breakdowns largest first. */
export async function inventorySummary(userId: string): Promise<InventorySummary> {
  const [idx, rows] = await Promise.all([
    PlaceIndex.load(db, userId),
    db
      .select({
        state: items.state,
        category: items.category,
        value: items.value,
        quantity: items.quantity,
        currentLocationId: items.currentLocationId,
      })
      .from(items)
      .where(liveItems(userId)),
  ]);
  const tally = <K>(key: (r: (typeof rows)[number]) => K) => {
    const m = new Map<K, number>();
    for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  // Cents, so the sum of two-decimal amounts is exact.
  const cents = rows.reduce(
    (sum, r) => (r.value == null ? sum : sum + Math.round(Number(r.value) * 100) * r.quantity),
    0
  );
  return {
    itemCount: rows.length,
    totalValue: cents / 100,
    byState: tally((r) => r.state).map(([state, count]) => ({ state, count })),
    byCategory: tally((r) => r.category).map(([category, count]) => ({ category, count })),
    byLocation: tally((r) => r.currentLocationId).map(([locationId, count]) => ({
      locationId,
      name: locationId ? (idx.byId.get(locationId)?.row.name ?? null) : null,
      count,
    })),
  };
}

function limitOf(raw: unknown): number {
  if (raw === undefined) return DEFAULT_LIMIT;
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1 || raw > MAX_LIMIT) {
    throw invalid('limit', `limit must be an integer from 1 to ${MAX_LIMIT}`);
  }
  return raw;
}

/** Changes newest first, with the rows each wrote. Filters name a live item or place (R2). */
export async function getHistory(
  userId: string,
  q: HistoryQuery
): Promise<{ changes: Change[]; nextCursor?: string }> {
  const input = v.record(q === undefined ? {} : q, 'query');
  v.onlyKeys(input, ['itemId', 'placeId', 'since', 'cursor', 'limit'], '');
  const limit = limitOf(input.limit);
  const where: SQL[] = [eq(changes.userId, userId)];

  if (input.since !== undefined) {
    const since = typeof input.since === 'string' ? new Date(input.since) : new Date(NaN);
    if (Number.isNaN(since.getTime())) throw invalid('since', 'since must be an ISO 8601 instant');
    where.push(gte(changes.createdAt, since));
  }
  if (input.cursor !== undefined) {
    if (typeof input.cursor !== 'string' || !/^\d{1,18}$/.test(input.cursor)) {
      throw invalid('cursor', 'cursor must be a nextCursor from an earlier page');
    }
    where.push(lt(changes.seq, Number(input.cursor)));
  }
  const touching = (entities: string[], entityId: string) =>
    exists(
      db
        .select({ one: sql`1` })
        .from(changeRows)
        .where(
          and(
            eq(changeRows.changeId, changes.id),
            inArray(changeRows.entity, entities as Array<'item'>),
            eq(changeRows.entityId, entityId)
          )
        )
    );
  if (input.itemId !== undefined) {
    const item = await liveItem(userId, input.itemId);
    where.push(
      or(
        touching(['item'], item.id),
        // Files attached to this item write `file` rows keyed by the file's id.
        exists(
          db
            .select({ one: sql`1` })
            .from(changeRows)
            .innerJoin(itemFiles, eq(itemFiles.id, changeRows.entityId))
            .where(
              and(
                eq(changeRows.changeId, changes.id),
                eq(changeRows.entity, 'file'),
                eq(itemFiles.itemId, item.id)
              )
            )
        )
      ) as SQL
    );
  }
  if (input.placeId !== undefined) {
    const place = await findPlace(db, userId, input.placeId, 'placeId');
    where.push(
      or(
        touching(['location', 'area', 'container'], place.row.id),
        // Uploads to a place's capture link write `capture` rows keyed by the capture's id.
        exists(
          db
            .select({ one: sql`1` })
            .from(changeRows)
            .innerJoin(captures, eq(captures.id, changeRows.entityId))
            .where(
              and(
                eq(changeRows.changeId, changes.id),
                eq(changeRows.entity, 'capture'),
                eq(captures.placeId, place.row.id)
              )
            )
        )
      ) as SQL
    );
  }

  const page = await db
    .select()
    .from(changes)
    .where(and(...where))
    .orderBy(desc(changes.seq))
    .limit(limit + 1);
  const shown = page.slice(0, limit);
  const rows = shown.length
    ? await db
        .select()
        .from(changeRows)
        .where(
          inArray(
            changeRows.changeId,
            shown.map((c) => c.id)
          )
        )
    : [];
  const out: Change[] = shown.map((c) => ({
    changeId: c.id,
    kind: c.kind,
    summary: c.summary,
    actorType: c.actorType,
    principalId: c.principalId,
    clientName: c.clientName,
    createdAt: c.createdAt,
    undoneBy: c.undoneByChangeId,
    undoes: c.undoesChangeId,
    rows: rows
      .filter((r) => r.changeId === c.id)
      .map((r) => ({ entity: r.entity, entityId: r.entityId, before: r.before, after: r.after })),
  }));
  return page.length > limit
    ? { changes: out, nextCursor: String(shown[shown.length - 1].seq) }
    : { changes: out };
}

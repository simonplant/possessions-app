import { and, eq, isNull } from 'drizzle-orm';
import {
  areas,
  containers,
  locations,
  type Area,
  type Container,
  type Location,
} from '@/db/schema';
import type { Item as ItemRow } from '@/db/schema/items';
import type { ItemFileRow } from '@/db/schema/item-files';
import { notFound } from './errors';
import type { Q } from './change';
import type { Item, ItemFile, Place, PlaceKind } from './types';
import { idOrNotFound } from './validate';

export const PATH_SEPARATOR = ' › ';

export type PlaceRow =
  | { kind: 'location'; row: Location }
  | { kind: 'area'; row: Area }
  | { kind: 'container'; row: Container };

export const parentOf = (p: PlaceRow): string | null =>
  p.kind === 'location' ? null : p.kind === 'area' ? p.row.locationId : p.row.areaId;

/** The kind a place's parent must be; one level up the fixed hierarchy. */
export const PARENT_KIND: Record<PlaceKind, PlaceKind | null> = {
  location: null,
  area: 'location',
  container: 'area',
};

/** Every live place a user owns, for paths and trees. */
export class PlaceIndex {
  readonly byId = new Map<string, PlaceRow>();

  static async load(q: Q, userId: string): Promise<PlaceIndex> {
    const live = <T extends typeof locations | typeof areas | typeof containers>(t: T) =>
      and(eq(t.userId, userId), isNull(t.deletedAt));
    const [ls, as, cs] = await Promise.all([
      q.select().from(locations).where(live(locations)),
      q.select().from(areas).where(live(areas)),
      q.select().from(containers).where(live(containers)),
    ]);
    const idx = new PlaceIndex();
    for (const row of ls) idx.byId.set(row.id, { kind: 'location', row });
    for (const row of as) idx.byId.set(row.id, { kind: 'area', row });
    for (const row of cs) idx.byId.set(row.id, { kind: 'container', row });
    return idx;
  }

  path(id: string | null): string {
    const names: string[] = [];
    for (let p = id ? this.byId.get(id) : undefined; p;) {
      names.unshift(p.row.name);
      const parent = parentOf(p);
      p = parent ? this.byId.get(parent) : undefined;
    }
    return names.join(PATH_SEPARATOR);
  }

  place(id: string): Place {
    const p = this.byId.get(id);
    if (!p) throw notFound('placeId');
    return toPlace(p, this.path(id));
  }

  children(id: string): Place[] {
    return [...this.byId.entries()]
      .filter(([, p]) => parentOf(p) === id)
      .map(([cid]) => this.place(cid))
      .sort(byName);
  }
}

export const byName = <T extends { name: string; id: string }>(a: T, b: T) =>
  a.name.localeCompare(b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function toPlace(p: PlaceRow, path: string): Place {
  const { row } = p;
  const place: Place = {
    id: row.id,
    kind: p.kind,
    name: row.name,
    parentId: parentOf(p),
    path,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (row.description != null) place.description = row.description;
  if (p.kind === 'location' && p.row.address != null) place.address = p.row.address;
  if (p.kind === 'container' && p.row.label != null) place.label = p.row.label;
  return place;
}

/** Loads one live place of the user, of any kind; NOT_FOUND otherwise. */
export async function findPlace(
  q: Q,
  userId: string,
  rawId: unknown,
  field: string,
  lock?: 'update' | 'share'
): Promise<PlaceRow> {
  const id = idOrNotFound(rawId, field);
  const one = async <T extends typeof locations | typeof areas | typeof containers>(t: T) => {
    const query = q
      .select()
      .from(t as typeof locations)
      .where(and(eq(t.id, id), eq(t.userId, userId), isNull(t.deletedAt)));
    const rows = lock ? await query.for(lock) : await query;
    return rows[0] as unknown;
  };
  const l = await one(locations);
  if (l) return { kind: 'location', row: l as Location };
  const a = await one(areas);
  if (a) return { kind: 'area', row: a as Area };
  const c = await one(containers);
  if (c) return { kind: 'container', row: c as Container };
  throw notFound(field);
}

/**
 * Share-locks a live place and, for a container, its area, so no concurrent delete or move can
 * change the derived columns an item takes from it before this transaction commits.
 */
export async function lockPlaceForItems(
  q: Q,
  userId: string,
  rawId: unknown,
  field: string
): Promise<PlaceRow> {
  const place = await findPlace(q, userId, rawId, field, 'share');
  if (place.kind === 'container') await findPlace(q, userId, place.row.areaId, field, 'share');
  return place;
}

export type PlaceColumns = {
  currentLocationId: string | null;
  currentAreaId: string | null;
  currentContainerId: string | null;
};

/**
 * The derived place columns of an item placed directly in `id` (or nowhere): a container carries
 * its area and that area's location; an area carries its location.
 */
export function placeColumns(id: string | null, idx: PlaceIndex): PlaceColumns {
  const none: PlaceColumns = {
    currentLocationId: null,
    currentAreaId: null,
    currentContainerId: null,
  };
  const p = id ? idx.byId.get(id) : undefined;
  if (!p) return none;
  if (p.kind === 'location') return { ...none, currentLocationId: p.row.id };
  if (p.kind === 'area')
    return { ...none, currentLocationId: p.row.locationId, currentAreaId: p.row.id };
  return {
    currentLocationId: placeColumns(p.row.areaId, idx).currentLocationId,
    currentAreaId: p.row.areaId,
    currentContainerId: p.row.id,
  };
}

export const sameColumns = (a: PlaceColumns, b: PlaceColumns) =>
  a.currentLocationId === b.currentLocationId &&
  a.currentAreaId === b.currentAreaId &&
  a.currentContainerId === b.currentContainerId;

export const itemPlaceId = (
  r: Pick<ItemRow, 'currentLocationId' | 'currentAreaId' | 'currentContainerId'>
) => r.currentContainerId ?? r.currentAreaId ?? r.currentLocationId ?? null;

export function toItem(r: ItemRow, idx: PlaceIndex): Item {
  const placeId = itemPlaceId(r);
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    category: r.category,
    quantity: r.quantity,
    value: r.value == null ? null : Number(r.value),
    purchaseDate: r.purchaseDate,
    notes: r.notes,
    state: r.state,
    stateNote: r.stateNote,
    counterparty: r.counterparty,
    dueDate: r.dueDate,
    placeId,
    path: idx.path(placeId),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export const fileUrl = (id: string) => `/api/files/${id}`;

export function toItemFile(r: ItemFileRow): ItemFile {
  const file: ItemFile = {
    id: r.id,
    kind: r.kind,
    mimeType: r.mimeType,
    size: r.size,
    filename: r.filename,
    url: fileUrl(r.id),
    createdAt: r.createdAt,
  };
  if (r.thumbnailKey) file.thumbnailUrl = `${fileUrl(r.id)}?thumbnail=1`;
  return file;
}

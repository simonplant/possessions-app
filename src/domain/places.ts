import { and, eq, isNull } from 'drizzle-orm';
import { areas, captures, containers, items } from '@/db/schema';
import { conflict, invalid } from './errors';
import { withChange, type Row, type Writer } from './change';
import {
  findPlace,
  itemPlaceId,
  PARENT_KIND,
  PlaceIndex,
  placeColumns,
  sameColumns,
  type PlaceRow,
} from './model';
import type { Actor, Place, PlaceDetails, PlaceKind } from './types';
import * as v from './validate';

const KINDS: readonly PlaceKind[] = ['location', 'area', 'container'];
const DETAIL_KEYS: Record<PlaceKind, readonly (keyof PlaceDetails)[]> = {
  location: ['description', 'address'],
  area: ['description'],
  container: ['description', 'label'],
};

function details(kind: PlaceKind, raw: unknown): Record<string, string | null> {
  if (raw === undefined) return {};
  const d = v.record(raw, 'details');
  v.onlyKeys(d, DETAIL_KEYS[kind], 'details');
  const out: Record<string, string | null> = {};
  for (const [k, val] of Object.entries(d)) {
    const t = v.text(val, `details.${k}`);
    if (t !== undefined) out[k] = t;
  }
  return out;
}

/** The parent must be exactly one level up: location › area › container. */
function checkParent(kind: PlaceKind, parent: PlaceRow) {
  if (parent.kind !== PARENT_KIND[kind]) {
    throw invalid('parentId', `a ${kind} goes inside a ${PARENT_KIND[kind]}, not a ${parent.kind}`);
  }
}

const parentColumn = (kind: PlaceKind, parentId: string) =>
  kind === 'area' ? { locationId: parentId } : { areaId: parentId };

/** Rewrites the derived place columns of live items under `p` that no longer match. */
export async function rederiveItemsUnder(w: Writer, p: PlaceRow) {
  if (p.kind === 'location') return;
  const under =
    p.kind === 'area' ? eq(items.currentAreaId, p.row.id) : eq(items.currentContainerId, p.row.id);
  const ids = await w.tx
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.userId, w.userId), isNull(items.deletedAt), under));
  if (!ids.length) return;
  const idx = await PlaceIndex.load(w.tx, w.userId);
  for (const row of await w.lock(
    'item',
    ids.map((r) => r.id)
  )) {
    const current = row as unknown as typeof items.$inferSelect;
    const want = placeColumns(itemPlaceId(current), idx);
    if (!sameColumns(current, want)) await w.update('item', row, want);
  }
}

/** True when a place has live child places or live items directly or beneath it. */
export async function hasLiveContents(w: Writer, p: PlaceRow): Promise<boolean> {
  const liveItem = and(eq(items.userId, w.userId), isNull(items.deletedAt));
  const holds =
    p.kind === 'location'
      ? eq(items.currentLocationId, p.row.id)
      : p.kind === 'area'
        ? eq(items.currentAreaId, p.row.id)
        : eq(items.currentContainerId, p.row.id);
  const [item] = await w.tx
    .select({ id: items.id })
    .from(items)
    .where(and(liveItem, holds))
    .limit(1);
  if (item) return true;
  const [held] = await w.tx
    .select({ id: captures.id })
    .from(captures)
    .where(
      and(
        eq(captures.userId, w.userId),
        eq(captures.placeId, p.row.id),
        isNull(captures.processedAt),
        isNull(captures.deletedAt)
      )
    )
    .limit(1);
  if (held) return true;
  if (p.kind === 'location') {
    const [child] = await w.tx
      .select({ id: areas.id })
      .from(areas)
      .where(and(eq(areas.locationId, p.row.id), isNull(areas.deletedAt)))
      .limit(1);
    return !!child;
  }
  if (p.kind === 'area') {
    const [child] = await w.tx
      .select({ id: containers.id })
      .from(containers)
      .where(and(eq(containers.areaId, p.row.id), isNull(containers.deletedAt)))
      .limit(1);
    return !!child;
  }
  return false;
}

async function placeOut(w: Writer, id: string): Promise<Place> {
  return (await PlaceIndex.load(w.tx, w.userId)).place(id);
}

export async function createPlace(
  a: Actor,
  p: { kind: PlaceKind; name: string; parentId?: string; details?: PlaceDetails }
): Promise<{ changeId: string; place: Place }> {
  v.actor(a);
  const input = v.record(p, 'place');
  v.onlyKeys(input, ['kind', 'name', 'parentId', 'details'], '');
  const kind = v.oneOf(input.kind, KINDS, 'kind');
  const name = v.name(input.name, 'name');
  const extra = details(kind, input.details);
  const needsParent = PARENT_KIND[kind] !== null;
  if (needsParent && input.parentId === undefined) {
    throw invalid('parentId', `a ${kind} needs parentId (a ${PARENT_KIND[kind]})`);
  }
  if (!needsParent && input.parentId !== undefined) {
    throw invalid('parentId', 'a location has no parent');
  }

  const { changeId, result } = await withChange(
    a,
    'createPlace',
    `Created ${kind} ${name}`,
    async (w) => {
      const values: Record<string, unknown> = { name, ...extra };
      if (needsParent) {
        const parent = await findPlace(w.tx, a.userId, input.parentId, 'parentId', 'update');
        checkParent(kind, parent);
        Object.assign(values, parentColumn(kind, parent.row.id));
      }
      const row = await w.insert(kind, values);
      return placeOut(w, row.id);
    }
  );
  return { changeId, place: result };
}

export async function updatePlace(
  a: Actor,
  placeId: string,
  f: { name?: string; details?: PlaceDetails; parentId?: string }
): Promise<{ changeId: string; place: Place }> {
  v.actor(a);
  const input = v.record(f, 'fields');
  v.onlyKeys(input, ['name', 'details', 'parentId'], '');
  const name = input.name === undefined ? undefined : v.name(input.name, 'name');

  const { changeId, result } = await withChange(a, 'updatePlace', 'Updated place', async (w) => {
    // Parent before child: places lock top-down (location › area › container) everywhere.
    const parent =
      input.parentId === undefined
        ? undefined
        : await findPlace(w.tx, a.userId, input.parentId, 'parentId', 'update');
    const place = await findPlace(w.tx, a.userId, placeId, 'placeId', 'update');
    const patch: Record<string, unknown> = { ...details(place.kind, input.details) };
    if (name !== undefined) patch.name = name;
    let moved = false;
    if (parent) {
      if (place.kind === 'location') throw invalid('parentId', 'a location has no parent');
      checkParent(place.kind, parent);
      Object.assign(patch, parentColumn(place.kind, parent.row.id));
      moved = true;
    }
    if (!Object.keys(patch).length) {
      throw invalid('fields', 'give at least one of name, details, parentId');
    }
    const row = await w.update(place.kind, place.row as unknown as Row, patch);
    w.summary = `Updated ${place.kind} ${row.name as string}`;
    if (moved) await rederiveItemsUnder(w, { kind: place.kind, row } as PlaceRow);
    return placeOut(w, row.id);
  });
  return { changeId, place: result };
}

export async function deletePlace(a: Actor, placeId: string): Promise<{ changeId: string }> {
  v.actor(a);
  const { changeId } = await withChange(a, 'deletePlace', 'Deleted place', async (w) => {
    const place = await findPlace(w.tx, a.userId, placeId, 'placeId', 'update');
    if (await hasLiveContents(w, place)) {
      throw conflict(
        'the place still holds places, items or captures; move, delete or process them first',
        'placeId'
      );
    }
    await w.softDelete(place.kind, place.row as unknown as Row);
    w.summary = `Deleted ${place.kind} ${place.row.name}`;
  });
  return { changeId };
}

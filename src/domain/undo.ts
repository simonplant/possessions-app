import { and, eq, isNull } from 'drizzle-orm';
import { changeRows, changes, items } from '@/db/schema';
import type { ChangeEntity } from '@/db/schema/changes';
import { conflict, DomainError, notFound } from './errors';
import { withChange, type Row, type Writer } from './change';
import {
  PlaceIndex,
  itemPlaceId,
  placeColumns,
  sameColumns,
  type PlaceColumns,
  type PlaceRow,
  lockPlaceForItems,
} from './model';
import { hasLiveContents, rederiveItemsUnder } from './places';
import type { Actor } from './types';
import * as v from './validate';

const PLACE_ENTITIES: ChangeEntity[] = ['location', 'area', 'container'];
const isPlace = (e: ChangeEntity): e is PlaceRow['kind'] => PLACE_ENTITIES.includes(e);

const WRITTEN_SINCE = 'a row this change wrote has been written since; undo the later change first';
const DANGLING = 'undoing this would put a row inside a place or item that is deleted now';
const HOLDS = 'undoing this would delete a place that holds live places or items';

/**
 * After the restores, every live row must reference only live rows, and no place may be deleted
 * while it holds live contents (R5).
 */
async function checkReferences(w: Writer) {
  // Share-lock every place a restored live row points at, so a concurrent delete or move waits.
  const refs: Record<PlaceRow['kind'], Set<string>> = {
    location: new Set(),
    area: new Set(),
    container: new Set(),
  };
  const add = (kind: PlaceRow['kind'], id: unknown) => {
    if (typeof id === 'string') refs[kind].add(id);
  };
  for (const { entity, after } of w.touched()) {
    if (after.deletedAt) continue;
    if (entity === 'area' || entity === 'container') {
      add('location', after.locationId);
      add('area', after.areaId);
    }
  }
  for (const kind of PLACE_ENTITIES as PlaceRow['kind'][]) {
    await w.lock(kind, [...refs[kind]].sort(), { mode: 'share' });
  }
  // An item is locked with its place as that place stands now (a container's current area).
  for (const { entity, after } of w.touched()) {
    if (entity !== 'item' || after.deletedAt) continue;
    const placeId = itemPlaceId(after as unknown as PlaceColumns);
    if (!placeId) continue;
    try {
      await lockPlaceForItems(w.tx, w.userId, placeId, 'changeId');
    } catch (e) {
      if (e instanceof DomainError && e.code === 'NOT_FOUND') throw conflict(DANGLING, 'changeId');
      throw e;
    }
  }

  const idx = await PlaceIndex.load(w.tx, w.userId);
  const livePlace = (id: unknown) => id == null || idx.byId.has(id as string);

  // A restored item takes its derived columns from its place as that place stands now.
  for (const r of w.touched()) {
    if (r.entity !== 'item' || r.after.deletedAt) continue;
    const placeId = itemPlaceId(r.after as unknown as PlaceColumns);
    if (placeId && !idx.byId.has(placeId)) throw conflict(DANGLING, 'changeId');
    const want = placeColumns(placeId, idx);
    if (!sameColumns(r.after as unknown as PlaceColumns, want))
      await w.update('item', r.after, want);
  }

  for (const r of w.touched()) {
    const row = r.after;
    if (isPlace(r.entity)) {
      if (row.deletedAt) {
        const place = { kind: r.entity, row } as unknown as PlaceRow;
        if (await hasLiveContents(w, place)) throw conflict(HOLDS, 'changeId');
      } else if (!livePlace(row.locationId) || !livePlace(row.areaId)) {
        throw conflict(DANGLING, 'changeId');
      }
    } else if (r.entity === 'item' && !row.deletedAt) {
      if (![row.currentLocationId, row.currentAreaId, row.currentContainerId].every(livePlace)) {
        throw conflict(DANGLING, 'changeId');
      }
    } else if (r.entity === 'file' && !row.deletedAt) {
      const [item] = await w.tx
        .select({ id: items.id })
        .from(items)
        .where(
          and(
            eq(items.id, row.itemId as string),
            eq(items.userId, w.userId),
            isNull(items.deletedAt)
          )
        );
      if (!item) throw conflict(DANGLING, 'changeId');
    }
  }
}

export async function undoChange(a: Actor, changeId: string): Promise<{ changeId: string }> {
  v.actor(a);
  const id = v.idOrNotFound(changeId, 'changeId');
  const { changeId: undoId } = await withChange(
    a,
    'undoChange',
    'Undid a change',
    async (w) => {
      const [original] = await w.tx
        .select()
        .from(changes)
        .where(and(eq(changes.id, id), eq(changes.userId, a.userId)))
        .for('update');
      if (!original) throw notFound('changeId');
      if (original.undoneByChangeId) throw conflict('that change is already undone', 'changeId');

      const rows = (await w.tx.select().from(changeRows).where(eq(changeRows.changeId, id))).sort(
        (x, y) => x.entity.localeCompare(y.entity) || x.entityId.localeCompare(y.entityId)
      );
      const current: Row[] = [];
      for (const r of rows) {
        const [row] = await w.lock(r.entity, [r.entityId], { includeDeleted: true });
        // The row still holds what this change wrote only if no later change has stamped it.
        if (!row || row.lastChangeId !== r.after.lastChangeId) {
          throw conflict(WRITTEN_SINCE, 'changeId');
        }
        current.push(row);
      }

      for (const [i, r] of rows.entries()) {
        if (r.before === null) await w.softDelete(r.entity, current[i]);
        else await w.restore(r.entity, current[i], r.before);
      }
      for (const r of w.touched()) {
        if ((r.entity === 'area' || r.entity === 'container') && !r.after.deletedAt) {
          await rederiveItemsUnder(w, { kind: r.entity, row: r.after } as unknown as PlaceRow);
        }
      }
      await checkReferences(w);

      await w.tx.update(changes).set({ undoneByChangeId: w.changeId }).where(eq(changes.id, id));
      w.summary = `Undid: ${original.summary}`;
    },
    { undoes: id }
  );
  return { changeId: undoId };
}

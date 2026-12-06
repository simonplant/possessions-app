import type { Item as ItemRow } from '@/db/schema/items';
import { ItemState as STATES } from '@/db/schema/items';
import { invalid, notFound } from './errors';
import { withChange, type Row, type Writer } from './change';
import { captureIdsOf, captureToPhotos, lockCaptures, noRepeatedCaptures } from './captures';
import { withBlobs } from './files';
import { lockPlaceForItems, PlaceIndex, placeColumns, toItem } from './model';
import type { Actor, Item, ItemFields, ItemState, NewItem } from './types';
import * as v from './validate';

export const ITEM_STATES = Object.values(STATES) as ItemState[];
const FIELD_KEYS = [
  'name',
  'description',
  'category',
  'quantity',
  'value',
  'purchaseDate',
  'notes',
];
const MAX_ADD = 50;
const MAX_MOVE = 100;

/** Validated column values for ItemFields; absent keys stay absent. */
function itemColumns(f: Record<string, unknown>, prefix: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const set = (k: string, val: unknown) => {
    if (val !== undefined) out[k] = val;
  };
  if (f.name !== undefined) set('name', v.name(f.name, `${prefix}name`));
  set('description', v.text(f.description, `${prefix}description`));
  set('category', v.text(f.category, `${prefix}category`, 100));
  set('quantity', v.quantity(f.quantity, `${prefix}quantity`));
  set('value', v.money(f.value, `${prefix}value`));
  set('purchaseDate', v.calendarDate(f.purchaseDate, `${prefix}purchaseDate`));
  set('notes', v.text(f.notes, `${prefix}notes`));
  return out;
}

/** Locks the caller's live items; NOT_FOUND if any ID is absent, deleted or foreign. */
export async function loadItems(w: Writer, ids: string[], field: string): Promise<Row[]> {
  const clean = [...new Set(ids.map((id) => v.idOrNotFound(id, field)))];
  const rows = await w.lock('item', clean);
  if (rows.length !== clean.length) throw notFound(field);
  return rows;
}

const asItem = (r: Row) => r as unknown as ItemRow;

export async function addItems(
  a: Actor,
  entries: NewItem[]
): Promise<{ changeId: string; items: Item[] }> {
  v.actor(a);
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > MAX_ADD) {
    throw invalid('items', `items must hold 1 to ${MAX_ADD} entries`);
  }
  const parsed = entries.map((raw, i) => {
    const prefix = `items.${i}.`;
    const e = v.record(raw, `items.${i}`);
    v.onlyKeys(e, [...FIELD_KEYS, 'placeId', 'state', 'captureIds'], `items.${i}`);
    const cols = itemColumns(e, prefix);
    cols.name = v.name(e.name, `${prefix}name`);
    cols.state = e.state === undefined ? 'ACTIVE' : v.oneOf(e.state, ITEM_STATES, `${prefix}state`);
    const captures = {
      ids: captureIdsOf(e.captureIds, `${prefix}captureIds`),
      field: `${prefix}captureIds`,
    };
    return { cols, placeId: e.placeId, field: `${prefix}placeId`, captures };
  });
  noRepeatedCaptures(parsed.map((p) => p.captures));

  const summary = `Added ${entries.length} item${entries.length === 1 ? '' : 's'}`;
  const { changeId, result } = await withBlobs('addItems', (blobs) =>
    withChange(a, 'addItems', summary, async (w) => {
      const targets = new Map<string, string>();
      for (const p of parsed) {
        if (p.placeId === undefined) continue;
        const id = v.idOrNotFound(p.placeId, p.field);
        if (!targets.has(id)) targets.set(id, p.field);
      }
      for (const [id, field] of [...targets].sort(([x], [y]) => (x < y ? -1 : 1))) {
        await lockPlaceForItems(w.tx, a.userId, id, field);
      }
      const captured = await lockCaptures(
        w,
        parsed.map((p) => p.captures)
      );
      const idx = await PlaceIndex.load(w.tx, a.userId);
      const out: Item[] = [];
      for (const p of parsed) {
        const placeId = p.placeId === undefined ? null : (p.placeId as string).toLowerCase();
        const row = await w.insert('item', { ...p.cols, ...placeColumns(placeId, idx) });
        const rows = (p.captures.ids ?? []).map((id) => captured.get(id) as Row);
        await captureToPhotos(w, blobs, row.id, rows);
        out.push(toItem(asItem(row), idx));
      }
      return out;
    })
  );
  return { changeId, items: result };
}

export async function updateItem(
  a: Actor,
  itemId: string,
  f: ItemFields
): Promise<{ changeId: string; item: Item }> {
  v.actor(a);
  const input = v.record(f, 'fields');
  v.onlyKeys(input, FIELD_KEYS, '');
  const cols = itemColumns(input, '');
  if (!Object.keys(cols).length)
    throw invalid('fields', `give at least one of ${FIELD_KEYS.join(', ')}`);

  const { changeId, result } = await withChange(a, 'updateItem', 'Updated item', async (w) => {
    const [before] = await loadItems(w, [itemId], 'itemId');
    const row = await w.update('item', before, cols);
    w.summary = `Updated ${row.name as string}`;
    return toItem(asItem(row), await PlaceIndex.load(w.tx, a.userId));
  });
  return { changeId, item: result };
}

export async function moveItems(
  a: Actor,
  itemIds: string[],
  toPlaceId: string
): Promise<{ changeId: string; items: Item[] }> {
  v.actor(a);
  if (!Array.isArray(itemIds) || itemIds.length < 1 || itemIds.length > MAX_MOVE) {
    throw invalid('itemIds', `itemIds must hold 1 to ${MAX_MOVE} IDs`);
  }
  const { changeId, result } = await withChange(a, 'moveItems', 'Moved items', async (w) => {
    const target = await lockPlaceForItems(w.tx, a.userId, toPlaceId, 'toPlaceId');
    const rows = await loadItems(w, itemIds, 'itemIds');
    const idx = await PlaceIndex.load(w.tx, a.userId);
    const cols = placeColumns(target.row.id, idx);
    const moved = new Map<string, Item>();
    for (const row of rows)
      moved.set(row.id, toItem(asItem(await w.update('item', row, cols)), idx));
    w.summary = `Moved ${rows.length} item${rows.length === 1 ? '' : 's'} to ${idx.path(target.row.id)}`;
    return [...new Set(itemIds.map((id) => id.toLowerCase()))].map((id) => moved.get(id) as Item);
  });
  return { changeId, items: result };
}

export async function setItemState(
  a: Actor,
  itemId: string,
  s: { state: ItemState; note?: string; counterparty?: string; dueDate?: string }
): Promise<{ changeId: string; item: Item }> {
  v.actor(a);
  const input = v.record(s, 'state');
  v.onlyKeys(input, ['state', 'note', 'counterparty', 'dueDate'], '');
  const cols = {
    state: v.oneOf(input.state, ITEM_STATES, 'state'),
    stateNote: v.text(input.note, 'note') ?? null,
    counterparty: v.text(input.counterparty, 'counterparty', 255) ?? null,
    dueDate: v.calendarDate(input.dueDate, 'dueDate') ?? null,
  };

  const { changeId, result } = await withChange(a, 'setItemState', 'Set item state', async (w) => {
    const [before] = await loadItems(w, [itemId], 'itemId');
    const row = await w.update('item', before, cols);
    w.summary = `Set ${row.name as string} to ${cols.state}`;
    return toItem(asItem(row), await PlaceIndex.load(w.tx, a.userId));
  });
  return { changeId, item: result };
}

export async function deleteItem(a: Actor, itemId: string): Promise<{ changeId: string }> {
  v.actor(a);
  const { changeId } = await withChange(a, 'deleteItem', 'Deleted item', async (w) => {
    const [before] = await loadItems(w, [itemId], 'itemId');
    await w.softDelete('item', before);
    w.summary = `Deleted ${before.name as string}`;
  });
  return { changeId };
}

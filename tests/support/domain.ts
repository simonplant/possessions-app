import * as domain from '@/domain';
import type { Actor } from './users';

// The src/domain interface exactly as intent/mcp-core/plan-w2.md defines it. Binding the module to it
// makes `tsc` check every test call against the plan. Fields the plan leaves untyped are `unknown`.
export type PlaceKind = 'location' | 'area' | 'container';
export type ItemState = 'ACTIVE' | 'LOANED' | 'SOLD' | 'DONATED' | 'DISPOSED' | 'UNKNOWN';
export type FileKind = 'photo' | 'receipt' | 'warranty' | 'manual' | 'other';
export type PlaceDetails = { description?: string; address?: string; label?: string };
export type Place = {
  id: string;
  kind: PlaceKind;
  name: string;
  parentId: string | null;
  path: string;
  createdAt: unknown;
  updatedAt: unknown;
} & PlaceDetails;
export type PlaceTree = Array<Place & { itemCount: number; children: PlaceTree }>;
export type ItemFields = {
  name?: string;
  description?: unknown;
  category?: unknown;
  quantity?: number;
  value?: number | null;
  purchaseDate?: string;
  notes?: unknown;
};
export type NewItem = ItemFields & { name: string; placeId?: string; state?: ItemState };
export type Item = {
  id: string;
  name: string;
  description: unknown;
  category: unknown;
  quantity: number;
  value: number | null;
  purchaseDate: unknown;
  notes: unknown;
  state: ItemState;
  stateNote: unknown;
  counterparty: unknown;
  dueDate: unknown;
  placeId: string | null;
  path: string;
  createdAt: unknown;
  updatedAt: unknown;
};
export type ItemFile = {
  id: string;
  kind: FileKind;
  mimeType: unknown;
  size: unknown;
  filename: unknown;
  url: string;
  thumbnailUrl?: string | null;
  createdAt: unknown;
};
export type ChangeRow = { entity: string; entityId: string; before: unknown; after: unknown };
export type Change = {
  changeId: string;
  kind: string;
  summary: unknown;
  actorType: 'user' | 'agent';
  principalId: string;
  clientName: string;
  createdAt: unknown;
  undoneBy?: string | null;
  undoes?: string | null;
  rows: ChangeRow[];
};
export type HistoryQuery = {
  itemId?: string;
  placeId?: string;
  since?: string;
  cursor?: string;
  limit?: number;
};

export interface DomainApi {
  createPlace(
    a: Actor,
    p: { kind: PlaceKind; name: string; parentId?: string; details?: PlaceDetails }
  ): Promise<{ changeId: string; place: Place }>;
  updatePlace(
    a: Actor,
    placeId: string,
    f: { name?: string; details?: PlaceDetails; parentId?: string }
  ): Promise<{ changeId: string; place: Place }>;
  deletePlace(a: Actor, placeId: string): Promise<{ changeId: string }>;
  addItems(a: Actor, items: NewItem[]): Promise<{ changeId: string; items: Item[] }>;
  updateItem(a: Actor, itemId: string, f: ItemFields): Promise<{ changeId: string; item: Item }>;
  moveItems(
    a: Actor,
    itemIds: string[],
    toPlaceId: string
  ): Promise<{ changeId: string; items: Item[] }>;
  setItemState(
    a: Actor,
    itemId: string,
    s: { state: ItemState; note?: string; counterparty?: string; dueDate?: string }
  ): Promise<{ changeId: string; item: Item }>;
  deleteItem(a: Actor, itemId: string): Promise<{ changeId: string }>;
  attachFile(
    a: Actor,
    itemId: string,
    f: { kind: FileKind; bytes: Uint8Array; mimeType: string; filename?: string }
  ): Promise<{ changeId: string; file: ItemFile }>;
  undoChange(a: Actor, changeId: string): Promise<{ changeId: string }>;
  getItem(userId: string, itemId: string): Promise<Item & { path: string; files: ItemFile[] }>;
  getPlace(
    userId: string,
    placeId: string
  ): Promise<{ place: Place; children: Place[]; items: Item[] }>;
  listPlaces(userId: string): Promise<PlaceTree>;
  getHistory(
    userId: string,
    q: HistoryQuery
  ): Promise<{ changes: Change[]; nextCursor?: string | null }>;
}

export const d: DomainApi = domain;

/** Deliberately out-of-contract input, for failure-mode tests. */
export const invalid = <T>(v: unknown): T => v as T;

export type DomainErrorShape = { code: string; field?: string; message: string };

/** Awaits a call that must reject with a DomainError and returns its shape. */
export async function rejection(p: Promise<unknown>): Promise<DomainErrorShape> {
  const outcome = await p.then(
    () => ({ rejected: false as const }),
    (error: unknown) => ({ rejected: true as const, error })
  );
  if (!outcome.rejected) throw new Error('expected a DomainError, but the call succeeded');
  const e = outcome.error as Partial<DomainErrorShape>;
  expect(typeof e.code).toBe('string');
  expect(typeof e.message).toBe('string');
  return { code: String(e.code), field: e.field, message: String(e.message) };
}

/** Asserts the DomainError code and, when `field` is given, its field (plan-w2 "Input limits"). */
export async function expectCode(
  p: Promise<unknown>,
  code: string,
  field?: string
): Promise<DomainErrorShape> {
  const e = await rejection(p);
  if (field === undefined) expect(e.code).toBe(code);
  else expect({ code: e.code, field: e.field }).toEqual({ code, field });
  return e;
}

/** A read that may legitimately be NOT_FOUND; any other failure propagates. */
async function readOrNotFound<T>(p: Promise<T>): Promise<T | 'NOT_FOUND'> {
  return p.then(
    (v) => v,
    (e: unknown) => {
      if ((e as { code?: unknown }).code === 'NOT_FOUND') return 'NOT_FOUND' as const;
      throw e;
    }
  );
}

/** Every change for the user (or filtered), newest first, following nextCursor. */
export async function allChanges(
  userId: string,
  q: Omit<HistoryQuery, 'cursor'> = {}
): Promise<Change[]> {
  const out: Change[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 1000; page++) {
    const res = await d.getHistory(userId, { ...q, cursor });
    out.push(...res.changes);
    cursor = res.nextCursor ?? undefined;
    if (!cursor) return out;
  }
  throw new Error('getHistory paged more than 1000 times');
}

const hasId = (v: unknown): v is { id: string } =>
  typeof v === 'object' && v !== null && typeof (v as { id?: unknown }).id === 'string';

/**
 * Comparable form of a read: drops `updatedAt` and orders id-bearing arrays by id.
 * inferred: undo is itself a write and may set updatedAt to now(); "every read equals its
 * pre-write value" (R4) is compared without it. List order is unspecified, so it is not compared.
 */
export function normalize(v: unknown): unknown {
  if (Array.isArray(v)) {
    const xs = v.map(normalize);
    return xs.every(hasId) ? [...xs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) : xs;
  }
  if (v === null || typeof v !== 'object' || v instanceof Date) return v;
  return Object.fromEntries(
    Object.entries(v)
      .filter(([k]) => k !== 'updatedAt')
      .map(([k, x]) => [k, normalize(x)])
  );
}

export type Ids = { items: string[]; places: string[] };

/** Everything the reads say about a user's inventory, for before/after comparison. */
export async function snapshot(userId: string, ids: Ids) {
  const items: Record<string, unknown> = {};
  for (const id of ids.items) items[id] = normalize(await readOrNotFound(d.getItem(userId, id)));
  const places: Record<string, unknown> = {};
  for (const id of ids.places) places[id] = normalize(await readOrNotFound(d.getPlace(userId, id)));
  return { tree: normalize(await d.listPlaces(userId)), items, places };
}

/** Snapshot plus the user's change IDs: equal before and after means nothing was written. */
export async function fullState(userId: string, ids: Ids) {
  return {
    ...(await snapshot(userId, ids)),
    changeIds: (await allChanges(userId)).map((c) => c.changeId),
  };
}

export function findInTree(tree: PlaceTree, id: string): PlaceTree[number] | undefined {
  for (const node of tree) {
    if (node.id === id) return node;
    const hit = findInTree(node.children, id);
    if (hit) return hit;
  }
  return undefined;
}

export function treeIds(tree: PlaceTree): string[] {
  return tree.flatMap((n) => [n.id, ...treeIds(n.children)]);
}

/**
 * Home (location) › Garage (area) › Bin 1, Bin 2 (containers); Home › Office (area);
 * Cabin (location) › Shed (area). Drill and Saw in Bin 1, Lamp in Office.
 */
export async function buildWorld(a: Actor) {
  const place = async (kind: PlaceKind, name: string, parentId?: string) =>
    (await d.createPlace(a, { kind, name, parentId })).place;
  const home = await place('location', 'Home');
  const garage = await place('area', 'Garage', home.id);
  const office = await place('area', 'Office', home.id);
  const bin1 = await place('container', 'Bin 1', garage.id);
  const bin2 = await place('container', 'Bin 2', garage.id);
  const cabin = await place('location', 'Cabin');
  const shed = await place('area', 'Shed', cabin.id);
  const pair = (
    await d.addItems(a, [
      { name: 'Drill', placeId: bin1.id },
      { name: 'Saw', placeId: bin1.id },
    ])
  ).items;
  const byName = (n: string) => {
    const hit = pair.find((i) => i.name === n);
    if (!hit) throw new Error(`addItems did not return ${n}`);
    return hit;
  };
  const drill = byName('Drill');
  const saw = byName('Saw');
  const {
    items: [lamp],
  } = await d.addItems(a, [{ name: 'Lamp', placeId: office.id }]);
  const places = { home, garage, office, bin1, bin2, cabin, shed };
  const items = { drill, saw, lamp };
  const ids: Ids = {
    places: Object.values(places).map((p) => p.id),
    items: Object.values(items).map((i) => i.id),
  };
  return { places, items, ids };
}
export type World = Awaited<ReturnType<typeof buildWorld>>;

/** 1×1 PNG. */
export const PNG = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64'
  )
);
export const PDF = Uint8Array.from(
  Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n', 'latin1')
);
/** 1×1 GIF: a real image of a type attachFile does not accept. */
export const GIF = Uint8Array.from(
  Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')
);
export const TEXT =Uint8Array.from(Buffer.from('just some text, no magic number', 'utf8'));
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** A PDF header padded to `size` bytes. */
export function pdfOfSize(size: number): Uint8Array {
  const out = new Uint8Array(size);
  out.set(PDF.subarray(0, Math.min(PDF.length, size)));
  return out;
}

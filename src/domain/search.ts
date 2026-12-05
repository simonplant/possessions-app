import { createHash } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import Fuse from 'fuse.js';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import type { Item as ItemRow } from '@/db/schema/items';
import { invalid } from './errors';
import { ITEM_STATES } from './items';
import { findPlace, PlaceIndex, toItem } from './model';
import type { Item, ItemState } from './types';
import * as v from './validate';

/** Synonyms for common household items; a term maps to its alternatives. */
const SYNONYMS: Record<string, string[]> = {
  couch: ['sofa', 'settee', 'loveseat', 'davenport'],
  sofa: ['couch', 'settee', 'loveseat', 'davenport'],
  wardrobe: ['closet', 'armoire', 'cupboard'],
  dresser: ['drawer', 'chest', 'bureau'],
  tv: ['television', 'monitor', 'screen', 'flatscreen'],
  television: ['tv', 'monitor', 'screen', 'flatscreen'],
  laptop: ['notebook', 'computer', 'macbook', 'chromebook'],
  computer: ['pc', 'desktop', 'laptop', 'mac'],
  phone: ['mobile', 'cell', 'smartphone', 'iphone', 'android'],
  tablet: ['ipad', 'kindle', 'e-reader'],
  fridge: ['refrigerator', 'freezer', 'icebox'],
  refrigerator: ['fridge', 'freezer', 'icebox'],
  stove: ['oven', 'range', 'cooktop'],
  oven: ['stove', 'range', 'cooktop'],
  microwave: ['microwave oven'],
  lamp: ['light', 'lighting', 'lantern'],
  rug: ['carpet', 'mat', 'runner'],
  blanket: ['throw', 'comforter', 'quilt', 'duvet'],
  pillow: ['cushion'],
  bicycle: ['bike', 'cycle'],
  bike: ['bicycle', 'cycle'],
  vacuum: ['hoover', 'dyson', 'cleaner'],
  camera: ['cam', 'dslr', 'webcam'],
  box: ['carton', 'crate', 'container'],
  bag: ['sack', 'pouch', 'tote'],
  suitcase: ['luggage', 'case', 'trunk'],
};

/** A term with its synonyms, lower-cased, the term first. */
export function synonymsFor(term: string): string[] {
  const t = term.toLowerCase();
  const out = new Set<string>([t]);
  for (const s of SYNONYMS[t] ?? []) out.add(s);
  for (const [key, values] of Object.entries(SYNONYMS)) {
    if (values.includes(t)) {
      out.add(key);
      values.forEach((s) => out.add(s));
    }
  }
  return [...out];
}

export type Rankable = {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  notes: string | null;
};
export type MatchType = 'exact' | 'prefix' | 'synonym' | 'fuzzy';
export type Ranked<T> = { row: T; matchType: MatchType; matchScore: number; matchedField: string };

export const DEFAULT_FUZZY_THRESHOLD = 0.4;

/**
 * Rows matching `query`, best first: exact name (100) > exact category (95) > name prefix (90) >
 * name word prefix (85) > category prefix (80) > synonym (75–65) > name, notes, description
 * substring (70–55) > fuzzy (≤ 50). Equal scores keep the input order.
 */
export function rankItems<T extends Rankable>(
  rows: T[],
  query: string,
  fuzzyThreshold = DEFAULT_FUZZY_THRESHOLD
): Ranked<T>[] {
  const q = query.trim();
  const lq = q.toLowerCase();
  if (!lq) return [];
  const lower = (s: string | null) => (s ?? '').toLowerCase();
  const out: Ranked<T>[] = [];
  const seen = new Set<string>();
  const hit = (row: T, matchType: MatchType, matchScore: number, matchedField: string) => {
    seen.add(row.id);
    out.push({ row, matchType, matchScore, matchedField });
  };

  for (const row of rows) {
    if (lower(row.name) === lq) hit(row, 'exact', 100, 'name');
    else if (lower(row.category) === lq) hit(row, 'exact', 95, 'category');
  }
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    const n = lower(row.name);
    if (n.startsWith(lq)) hit(row, 'prefix', 90, 'name');
    else if (n.split(/\s+/).some((w) => w.startsWith(lq))) hit(row, 'prefix', 85, 'name');
    else if (lower(row.category).startsWith(lq)) hit(row, 'prefix', 80, 'category');
  }
  const synonyms = synonymsFor(q).filter((s) => s !== lq);
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    for (const s of synonyms) {
      if (lower(row.name).includes(s)) hit(row, 'synonym', 75, 'name');
      else if (lower(row.category).includes(s)) hit(row, 'synonym', 70, 'category');
      else if (lower(row.notes).includes(s)) hit(row, 'synonym', 65, 'notes');
      if (seen.has(row.id)) break;
    }
  }
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    if (lower(row.name).includes(lq)) hit(row, 'prefix', 70, 'name');
    else if (lower(row.notes).includes(lq)) hit(row, 'prefix', 60, 'notes');
    else if (lower(row.description).includes(lq)) hit(row, 'prefix', 55, 'description');
  }
  const fuse = new Fuse(
    rows.filter((r) => !seen.has(r.id)),
    {
      keys: [
        { name: 'name', weight: 0.5 },
        { name: 'category', weight: 0.3 },
        { name: 'notes', weight: 0.15 },
        { name: 'description', weight: 0.05 },
      ],
      includeScore: true,
      includeMatches: true,
      threshold: fuzzyThreshold,
      minMatchCharLength: 2,
      ignoreLocation: true,
      findAllMatches: true,
    }
  );
  for (const r of fuse.search(q)) {
    hit(r.item, 'fuzzy', Math.round((1 - (r.score ?? 0)) * 50), r.matches?.[0]?.key ?? 'name');
  }
  return out.sort((a, b) => b.matchScore - a.matchScore);
}

/** Up to four alternative queries for a search that found nothing: synonyms, then similar names. */
export function suggestionsFor(query: string, names: string[]): string[] {
  const lq = query.toLowerCase().trim();
  const out: string[] = [];
  for (const term of lq.split(/\s+/).filter(Boolean)) {
    out.push(
      ...synonymsFor(term)
        .filter((s) => s !== term)
        .slice(0, 2)
    );
  }
  const fuse = new Fuse(
    names.map((name) => ({ name })),
    { keys: ['name'], threshold: 0.6, includeScore: true }
  );
  for (const r of fuse.search(query).slice(0, 3)) {
    if (r.item.name.toLowerCase() !== lq && !out.includes(r.item.name.toLowerCase())) {
      out.push(r.item.name);
    }
  }
  return [...new Set(out)].slice(0, 4);
}

const liveRows = (userId: string) =>
  db
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), isNull(items.deletedAt)));

const newestFirst = (a: ItemRow, b: ItemRow) =>
  b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

export type SearchQuery = {
  query?: string;
  placeId?: string;
  category?: string;
  state?: ItemState;
  cursor?: string;
  limit?: number;
};

/** The query and filters a cursor is bound to, normalised as they are applied. */
const bindingOf = (parts: Array<string | undefined>) =>
  createHash('sha256').update(JSON.stringify(parts)).digest('base64url').slice(0, 16);

const encodeCursor = (offset: number, binding: string) =>
  Buffer.from(`o:${offset}:${binding}`).toString('base64url');

/** Strict: only text encodeCursor issued decodes, since base64url decoding skips junk characters. */
function decodeCursor(raw: unknown, binding: string): number {
  const m =
    typeof raw === 'string'
      ? /^o:(\d{1,9}):([\w-]{16})$/.exec(Buffer.from(raw, 'base64url').toString())
      : null;
  if (!m || encodeCursor(Number(m[1]), m[2]) !== raw) {
    throw invalid('cursor', 'cursor must be a nextCursor from an earlier page');
  }
  if (m[2] !== binding) {
    throw invalid('cursor', 'cursor belongs to a different query or filters; drop it to start over');
  }
  return Number(m[1]);
}

const TERMINAL = new Set<string>(['SOLD', 'DONATED', 'DISPOSED']);

/**
 * The user's live items matching every filter; without `state`, SOLD, DONATED and DISPOSED are left out. `placeId` matches items in that place or beneath it.
 * With `query`, ranked by rankItems; without, newest first. `nextCursor` is set while more remain.
 */
export async function searchItems(
  userId: string,
  q: SearchQuery = {}
): Promise<{ items: Item[]; nextCursor?: string }> {
  const input = v.record(q, 'query');
  v.onlyKeys(input, ['query', 'placeId', 'category', 'state', 'cursor', 'limit'], '');
  const limit = input.limit === undefined ? DEFAULT_LIMIT : input.limit;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw invalid('limit', `limit must be an integer from 1 to ${MAX_LIMIT}`);
  }
  const state = input.state === undefined ? undefined : v.oneOf(input.state, ITEM_STATES, 'state');
  for (const k of ['query', 'category'] as const) {
    if (input[k] !== undefined && typeof input[k] !== 'string') {
      throw invalid(k, `${k} must be a string`);
    }
  }
  const text = ((input.query as string | undefined) ?? '').trim();
  const category = (input.category as string | undefined)?.toLowerCase();
  const placeKey = typeof input.placeId === 'string' ? input.placeId.toLowerCase() : undefined;
  const binding = bindingOf([text.toLowerCase(), placeKey, category, state]);
  const offset = input.cursor === undefined ? 0 : decodeCursor(input.cursor, binding);

  const place =
    input.placeId === undefined ? undefined : await findPlace(db, userId, input.placeId, 'placeId');
  const [idx, rows] = await Promise.all([PlaceIndex.load(db, userId), liveRows(userId)]);
  const filtered = rows
    .filter(
      (r) =>
        !place ||
        [r.currentLocationId, r.currentAreaId, r.currentContainerId].includes(place.row.id)
    )
    .filter((r) => category === undefined || (r.category ?? '').toLowerCase() === category)
    .filter((r) => (state === undefined ? !TERMINAL.has(r.state) : r.state === state))
    .sort(newestFirst);
  const ordered = text ? rankItems(filtered, text).map((r) => r.row) : filtered;
  const page = ordered.slice(offset, offset + limit).map((r) => toItem(r, idx));
  return offset + limit < ordered.length
    ? { items: page, nextCursor: encodeCursor(offset + limit, binding) }
    : { items: page };
}

export type WebSearchOptions = {
  limit: number;
  includeState?: string[];
  fuzzyThreshold?: number;
  filters?: {
    locationId?: string;
    areaId?: string;
    containerId?: string;
    category?: string;
    minValue?: number;
    maxValue?: number;
  };
};

/**
 * The web search (/api/search): items with how each matched. Without `includeState`, items in a
 * terminal state are left out; an empty query returns the most recently updated items.
 */
export async function webSearch(
  userId: string,
  query: string,
  opts: WebSearchOptions
): Promise<Array<Item & { matchType: MatchType; matchScore: number; matchedField: string }>> {
  const f = opts.filters ?? {};
  const states = opts.includeState?.length ? new Set(opts.includeState) : undefined;
  const value = (r: ItemRow) => (r.value ? Number(r.value) : 0);
  const [idx, rows] = await Promise.all([PlaceIndex.load(db, userId), liveRows(userId)]);
  const filtered = rows
    .filter((r) => (states ? states.has(r.state) : !TERMINAL.has(r.state)))
    .filter((r) => !f.locationId || r.currentLocationId === f.locationId)
    .filter((r) => !f.areaId || r.currentAreaId === f.areaId)
    .filter((r) => !f.containerId || r.currentContainerId === f.containerId)
    .filter((r) => !f.category || (r.category ?? '').toLowerCase() === f.category.toLowerCase())
    .filter((r) => f.minValue === undefined || value(r) >= f.minValue)
    .filter((r) => f.maxValue === undefined || value(r) <= f.maxValue)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  const ranked: Ranked<ItemRow>[] = query.trim()
    ? rankItems(filtered, query, opts.fuzzyThreshold)
    : filtered.map((row) => ({ row, matchType: 'exact', matchScore: 100, matchedField: 'recent' }));
  return ranked.slice(0, opts.limit).map(({ row, matchType, matchScore, matchedField }) => ({
    ...toItem(row, idx),
    matchType,
    matchScore,
    matchedField,
  }));
}

/** Suggestions for a query that found nothing, from synonyms and the user's item names. */
export async function webSuggestions(userId: string, query: string): Promise<string[]> {
  const names = await db
    .select({ name: items.name })
    .from(items)
    .where(and(eq(items.userId, userId), isNull(items.deletedAt)))
    .limit(100);
  return suggestionsFor(
    query,
    names.map((n) => n.name)
  );
}

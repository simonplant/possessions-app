import { z } from 'zod';
import { FILE_KINDS } from '@/db/schema/item-files';
import { ItemState } from '@/db/schema/items';
import type { Change, Item, ItemFile, Place, PlaceTree } from '@/domain/types';

/**
 * Domain values → MCP output shapes (plan-w3.md, Tools): ISO dates, `webUrl` on every item and place
 * (R15), every user- or agent-authored string through cleanText (R21).
 */

export const NAME_MAX = 255;
export const TEXT_MAX = 2000;

/** Control (DEL included), format, private-use, unassigned, U+2028 (Zl), U+2029 (Zp). */
const STRIPPED = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u;
/** Kept although in STRIPPED: \n, \t, U+200C (non-joiner) and U+200D (joiner). */
const KEPT = new Set(['\n', '\t', '‌', '‍']);
/** An emoji tag sequence (subdivision flag): black flag, tag specs, cancel tag; kept whole. */
const FLAG = /\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F}/uy;

/**
 * R21: drops STRIPPED but KEPT characters (tags inside a flag sequence are kept), then keeps at most
 * `max` UTF-16 code units without splitting a surrogate pair or a flag sequence.
 */
export function cleanText(text: string, max: number): string {
  let out = '';
  for (let at = 0; at < text.length;) {
    FLAG.lastIndex = at;
    const flag = FLAG.exec(text)?.[0];
    const unit = flag ?? String.fromCodePoint(text.codePointAt(at) as number);
    at += unit.length;
    if (!flag && STRIPPED.test(unit) && !KEPT.has(unit)) continue;
    if (out.length + unit.length > max) break;
    out += unit;
  }
  return out;
}

/** An agent-supplied key as an error message quotes it (R21): cleaned, at most 64 characters. */
export const quoteKey = (key: string) => cleanText(key, 64) || '(unprintable key)';

const name = (s: string) => cleanText(s, NAME_MAX);
const text = (s: string | null) => (s === null ? null : cleanText(s, TEXT_MAX));

// Read through a computed key so the build does not inline the build-time value of a NEXT_PUBLIC_ variable.
const APP_URL_VAR = ['NEXT', 'PUBLIC', 'APP', 'URL'].join('_');

/** APP_URL: the web app's origin, without a trailing slash. */
export const appUrl = () =>
  (process.env[APP_URL_VAR] || 'http://localhost:3000').replace(/\/+$/, '');

/** R15: the canonical web path of an item or place. */
export function placePath(p: { id: string; kind: Place['kind']; parentId: string | null }) {
  if (p.kind === 'location') return `/locations/${p.id}`;
  if (p.kind === 'area') return `/locations/${p.parentId}/areas/${p.id}`;
  return `/containers/${p.id}`;
}
export const itemPath = (id: string) => `/items/${id}`;
export const placeWebUrl = (p: Parameters<typeof placePath>[0]) => `${appUrl()}${placePath(p)}`;
export const itemWebUrl = (id: string) => `${appUrl()}${itemPath(id)}`;

// ---------------------------------------------------------------------------------------------
// Output schemas

const nstr = z.string().nullable();
const STATES = Object.values(ItemState) as [ItemState, ...ItemState[]];
export const ItemStateSchema = z.enum(STATES);
export const PlaceKindSchema = z.enum(['location', 'area', 'container']);

export const PlaceOutSchema = z.object({
  id: z.string(),
  kind: PlaceKindSchema,
  name: z.string(),
  parentId: nstr,
  path: z.string(),
  description: z.string().optional(),
  address: z.string().optional(),
  label: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  webUrl: z.string(),
});
export type PlaceOut = z.infer<typeof PlaceOutSchema>;

const ContainerNode = PlaceOutSchema.extend({
  itemCount: z.number().int(),
  children: z.array(z.never()),
});
const AreaNode = PlaceOutSchema.extend({
  itemCount: z.number().int(),
  children: z.array(ContainerNode),
});
const LocationNode = PlaceOutSchema.extend({
  itemCount: z.number().int(),
  children: z.array(AreaNode),
});
export const PlaceTreeSchema = z.array(LocationNode);
type TreeNode = PlaceOut & { itemCount: number; children: TreeNode[] };

export const ItemConciseSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: nstr,
  state: ItemStateSchema,
  path: z.string(),
  webUrl: z.string(),
});

export const ItemOutSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: nstr,
  category: nstr,
  quantity: z.number().int(),
  value: z.number().nullable(),
  purchaseDate: nstr,
  notes: nstr,
  state: ItemStateSchema,
  stateNote: nstr,
  counterparty: nstr,
  dueDate: nstr,
  placeId: nstr,
  path: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  webUrl: z.string(),
});
export type ItemOut = z.infer<typeof ItemOutSchema>;

export const FileOutSchema = z.object({
  id: z.string(),
  kind: z.enum(FILE_KINDS),
  mimeType: z.string(),
  size: z.number().int(),
  filename: nstr,
  url: z.string(),
  thumbnailUrl: nstr,
  createdAt: z.string(),
});

export const ItemDetailSchema = ItemOutSchema.extend({
  photos: z.array(FileOutSchema),
  documents: z.array(FileOutSchema),
});

export const ChangeOutSchema = z.object({
  changeId: z.string(),
  kind: z.string(),
  summary: z.string(),
  actorType: z.enum(['user', 'agent']),
  principalId: z.string(),
  clientName: z.string(),
  createdAt: z.string(),
  undoneBy: nstr,
  undoes: nstr,
  entities: z.array(
    z.object({ entity: z.string(), entityId: z.string(), name: z.string().optional() })
  ),
});

// ---------------------------------------------------------------------------------------------
// Presenters

const iso = (d: Date) => d.toISOString();

export function presentPlace(p: Place): PlaceOut {
  const out: PlaceOut = {
    id: p.id,
    kind: p.kind,
    name: name(p.name),
    parentId: p.parentId,
    path: cleanText(p.path, TEXT_MAX),
    createdAt: iso(p.createdAt),
    updatedAt: iso(p.updatedAt),
    webUrl: placeWebUrl(p),
  };
  if (p.description !== undefined) out.description = cleanText(p.description, TEXT_MAX);
  if (p.address !== undefined) out.address = cleanText(p.address, TEXT_MAX);
  if (p.label !== undefined) out.label = cleanText(p.label, TEXT_MAX);
  return out;
}

export function presentTree(t: PlaceTree): TreeNode[] {
  return t.map((n) => ({
    ...presentPlace(n),
    itemCount: n.itemCount,
    children: presentTree(n.children),
  }));
}

export function presentItem(i: Item): ItemOut {
  return {
    id: i.id,
    name: name(i.name),
    description: text(i.description),
    category: text(i.category),
    quantity: i.quantity,
    value: i.value,
    purchaseDate: i.purchaseDate,
    notes: text(i.notes),
    state: i.state,
    stateNote: text(i.stateNote),
    counterparty: text(i.counterparty),
    dueDate: i.dueDate,
    placeId: i.placeId,
    path: cleanText(i.path, TEXT_MAX),
    createdAt: iso(i.createdAt),
    updatedAt: iso(i.updatedAt),
    webUrl: itemWebUrl(i.id),
  };
}

export function presentConcise(i: Item): z.infer<typeof ItemConciseSchema> {
  const { id, name: n, category, state, path, webUrl } = presentItem(i);
  return { id, name: n, category, state, path, webUrl };
}

export function presentFile(f: ItemFile): z.infer<typeof FileOutSchema> {
  return {
    id: f.id,
    kind: f.kind,
    mimeType: f.mimeType,
    size: f.size,
    filename: f.filename === null ? null : name(f.filename),
    url: `${appUrl()}${f.url}`,
    thumbnailUrl: f.thumbnailUrl ? `${appUrl()}${f.thumbnailUrl}` : null,
    createdAt: iso(f.createdAt),
  };
}

export function presentItemDetail(
  i: Item & { files: ItemFile[] }
): z.infer<typeof ItemDetailSchema> {
  const files = i.files.map(presentFile);
  return {
    ...presentItem(i),
    photos: files.filter((f) => f.kind === 'photo'),
    documents: files.filter((f) => f.kind !== 'photo'),
  };
}

/** A change with the entities it touched, named where the row has a name; never raw rows. */
export function presentChange(c: Change): z.infer<typeof ChangeOutSchema> {
  const entities: z.infer<typeof ChangeOutSchema>['entities'] = [];
  const seen = new Set<string>();
  for (const r of c.rows) {
    const key = `${r.entity}:${r.entityId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const rowName = r.after?.name ?? r.before?.name;
    entities.push(
      typeof rowName === 'string'
        ? { entity: r.entity, entityId: r.entityId, name: name(rowName) }
        : { entity: r.entity, entityId: r.entityId }
    );
  }
  return {
    changeId: c.changeId,
    kind: c.kind,
    summary: cleanText(c.summary, TEXT_MAX),
    actorType: c.actorType,
    principalId: c.principalId,
    clientName: name(c.clientName),
    createdAt: iso(c.createdAt),
    undoneBy: c.undoneBy,
    undoes: c.undoes,
    entities,
  };
}

// ---------------------------------------------------------------------------------------------
// Compact text renderings for `content` (built from already-cleaned output)

export const itemLine = (i: { id: string; name: string; path: string }) =>
  `${i.name} [${i.id}]${i.path ? ` in ${i.path}` : ''}`;
export const placeLine = (p: { id: string; kind: string; name: string; path: string }) =>
  `${p.kind} ${p.name} [${p.id}] at ${p.path}`;
export const changeLine = (c: { changeId: string; createdAt: string; summary: string }) =>
  `${c.createdAt} ${c.summary} (changeId ${c.changeId})`;

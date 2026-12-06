import { z } from 'zod';
import { getHistory, getItem, getPlace, inventorySummary, listPlaces, searchItems } from '@/domain';
import {
  ChangeOutSchema,
  ItemConciseSchema,
  ItemDetailSchema,
  ItemOutSchema,
  ItemStateSchema,
  NAME_MAX,
  PlaceOutSchema,
  PlaceTreeSchema,
  TEXT_MAX,
  changeLine,
  cleanText,
  itemLine,
  placeLine,
  presentChange,
  presentConcise,
  presentItem,
  presentItemDetail,
  presentPlace,
  presentTree,
} from '../present';
import { ITEM_CARD_URI, PLACE_GRID_URI, gridMeta, itemMeta } from '../apps';
import { READ_ONLY, defineTool } from '../tool';

const id = (what: string) => z.string().describe(`ID of ${what}`);
const limit = z.number().int().min(1).max(100);

const lines = (header: string, rows: string[]) => [header, ...rows].join('\n');

export const searchItemsTool = defineTool({
  name: 'search_items',
  title: 'Search items',
  description:
    'Find items. With query, results are ranked: exact name, name prefix, a word in the name, then fuzzy matches on name, description and category. Without query, newest first. Filters combine. Follow nextCursor for more.',
  annotations: READ_ONLY,
  write: false,
  ui: PLACE_GRID_URI,
  input: z.strictObject({
    query: z.string().max(500).optional().describe('Words to match; omit to list newest first'),
    placeId: id('a location, area or container; matches items in it or beneath it').optional(),
    category: z.string().max(100).optional().describe('Exact category, case-insensitive'),
    state: ItemStateSchema.optional().describe(
      'Only items in this state; omitted, SOLD, DONATED and DISPOSED items are left out'
    ),
    cursor: z.string().optional().describe('nextCursor from the previous page'),
    limit: limit.optional().describe('Items per page, 1–100, default 25'),
    response_format: z
      .enum(['concise', 'detailed'])
      .optional()
      .describe(
        'concise (default): id, name, category, state, path, webUrl; detailed: every item field'
      ),
  }),
  output: z.object({
    items: z.array(z.union([ItemOutSchema, ItemConciseSchema])),
    nextCursor: z.string().optional(),
  }),
  run: async ({ response_format, ...q }, { principal }) => {
    const { items, nextCursor } = await searchItems(principal.userId, q);
    const out = items.map(response_format === 'detailed' ? presentItem : presentConcise);
    const header = `${out.length} item${out.length === 1 ? '' : 's'}${nextCursor ? `; more with cursor ${nextCursor}` : ''}`;
    return {
      data: nextCursor ? { items: out, nextCursor } : { items: out },
      text: lines(header, out.map(itemLine)),
      meta: await gridMeta(
        principal.userId,
        out.map((i) => i.id)
      ),
    };
  },
});

export const getItemTool = defineTool({
  name: 'get_item',
  title: 'Get item',
  description: 'One item with every field, its place path, photos[], documents[] and webUrl.',
  annotations: READ_ONLY,
  write: false,
  ui: ITEM_CARD_URI,
  input: z.strictObject({ itemId: id('the item') }),
  output: ItemDetailSchema,
  run: async ({ itemId }, { principal }) => {
    const item = presentItemDetail(await getItem(principal.userId, itemId));
    return {
      data: item,
      text: lines(itemLine(item), [
        `state ${item.state}, quantity ${item.quantity}${item.value === null ? '' : `, value ${item.value}`}`,
        `${item.photos.length} photos, ${item.documents.length} documents`,
        item.webUrl,
      ]),
      meta: await itemMeta(
        principal.userId,
        item.photos.map((p) => p.id)
      ),
    };
  },
});

export const listPlacesTool = defineTool({
  name: 'list_places',
  title: 'List places',
  description:
    'Every place as a tree: locations › areas › containers, each with itemCount (live items in it or beneath it) and webUrl.',
  annotations: READ_ONLY,
  write: false,
  input: z.strictObject({}),
  output: z.object({ places: PlaceTreeSchema }),
  run: async (_args, { principal }) => {
    const places = presentTree(await listPlaces(principal.userId));
    const out: string[] = [];
    const walk = (nodes: typeof places, depth: number) => {
      for (const n of nodes) {
        out.push(`${'  '.repeat(depth)}${n.kind} ${n.name} [${n.id}] ${n.itemCount} items`);
        walk(n.children, depth + 1);
      }
    };
    walk(places, 0);
    return { data: { places }, text: lines(`${places.length} locations`, out) };
  },
});

export const getPlaceTool = defineTool({
  name: 'get_place',
  title: 'Get place',
  description:
    'A place (location, area or container) with its child places and the items directly in it.',
  annotations: READ_ONLY,
  write: false,
  ui: PLACE_GRID_URI,
  input: z.strictObject({ placeId: id('a location, area or container') }),
  output: z.object({
    place: PlaceOutSchema,
    children: z.array(PlaceOutSchema),
    items: z.array(ItemOutSchema),
  }),
  run: async ({ placeId }, { principal }) => {
    const r = await getPlace(principal.userId, placeId);
    const place = presentPlace(r.place);
    const children = r.children.map(presentPlace);
    const items = r.items.map(presentItem);
    return {
      data: { place, children, items },
      text: lines(placeLine(place), [
        ...children.map((c) => `  ${placeLine(c)}`),
        ...items.map((i) => `  ${itemLine(i)}`),
      ]),
      meta: await gridMeta(
        principal.userId,
        items.map((i) => i.id)
      ),
    };
  },
});

export const getHistoryTool = defineTool({
  name: 'get_history',
  title: 'Get history',
  description:
    'Changes newest first, each with actor, client, changeId and the items and places it touched. Filter by itemId or placeId and since; follow nextCursor for more.',
  annotations: READ_ONLY,
  write: false,
  input: z.strictObject({
    itemId: id('an item').optional(),
    placeId: id('a place').optional(),
    since: z.string().optional().describe('ISO 8601 instant; changes at or after it'),
    cursor: z.string().optional().describe('nextCursor from the previous page'),
    limit: limit.optional().describe('Changes per page, 1–100, default 50'),
  }),
  output: z.object({ changes: z.array(ChangeOutSchema), nextCursor: z.string().optional() }),
  run: async (q, { principal }) => {
    const r = await getHistory(principal.userId, q);
    const changes = r.changes.map(presentChange);
    return {
      data: r.nextCursor ? { changes, nextCursor: r.nextCursor } : { changes },
      text: lines(`${changes.length} changes`, changes.map(changeLine)),
    };
  },
});

export const inventorySummaryTool = defineTool({
  name: 'inventory_summary',
  title: 'Inventory summary',
  description:
    'Live item count, total value (Σ value × quantity) and counts by state, category and top-level location.',
  annotations: READ_ONLY,
  write: false,
  input: z.strictObject({}),
  output: z.object({
    itemCount: z.number().int(),
    totalValue: z.number(),
    byState: z.array(z.object({ state: ItemStateSchema, count: z.number().int() })),
    byCategory: z.array(z.object({ category: z.string().nullable(), count: z.number().int() })),
    byLocation: z.array(
      z.object({
        locationId: z.string().nullable(),
        name: z.string().nullable(),
        count: z.number().int(),
      })
    ),
  }),
  run: async (_args, { principal }) => {
    const s = await inventorySummary(principal.userId);
    const data = {
      ...s,
      byCategory: s.byCategory.map((c) => ({
        category: c.category === null ? null : cleanText(c.category, TEXT_MAX),
        count: c.count,
      })),
      byLocation: s.byLocation.map((l) => ({
        ...l,
        name: l.name === null ? null : cleanText(l.name, NAME_MAX),
      })),
    };
    return {
      data,
      text: lines(`${data.itemCount} items, total value ${data.totalValue}`, [
        `by state: ${data.byState.map((x) => `${x.state} ${x.count}`).join(', ')}`,
        `by category: ${data.byCategory.map((x) => `${x.category ?? 'none'} ${x.count}`).join(', ')}`,
        `by location: ${data.byLocation.map((x) => `${x.name ?? 'no place'} ${x.count}`).join(', ')}`,
      ]),
    };
  },
});

export const READ_TOOLS = [
  searchItemsTool,
  getItemTool,
  listPlacesTool,
  getPlaceTool,
  getHistoryTool,
  inventorySummaryTool,
];

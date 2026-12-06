import { z } from 'zod';
import {
  addItems,
  attachFile,
  createPlace,
  deleteItem,
  deletePlace,
  moveItems,
  setItemState,
  undoChange,
  updateItem,
  updatePlace,
} from '@/domain';
import { FILE_KINDS } from '@/db/schema/item-files';
import { sniffMediaType } from '@/lib/media-type';
import { safeFetch } from '@/lib/safe-fetch';
import {
  FileOutSchema,
  ItemOutSchema,
  ItemStateSchema,
  PlaceKindSchema,
  PlaceOutSchema,
  itemLine,
  placeLine,
  presentFile,
  presentItem,
  presentPlace,
} from '../present';
import { ToolError } from '../result';
import { CREATES, DESTRUCTIVE, FETCHES, defineTool } from '../tool';

const id = (what: string) => z.string().describe(`ID of ${what}`);
const nameField = z.string().min(1).max(255);
const optText = z.string().max(10_000).nullable().optional();
const detail = z.string().max(10_000).optional();
const details = z
  .strictObject({
    description: detail,
    address: detail.describe('Locations only'),
    label: detail.describe('Containers only'),
  })
  .describe('Optional place details; an empty string clears one');

const itemFields = {
  description: optText,
  category: z.string().max(100).nullable().optional(),
  quantity: z.number().int().min(1).max(1_000_000).optional(),
  value: z.number().min(0).nullable().optional().describe('USD'),
  purchaseDate: z.string().optional().describe('YYYY-MM-DD'),
  notes: optText,
};

const changed = (changeId: string) => `changeId ${changeId}; undo_change reverses it`;

export const createPlaceTool = defineTool({
  name: 'create_place',
  title: 'Create place',
  description:
    'Create a location, an area inside a location, or a container inside an area. parentId is required for an area or container.',
  annotations: CREATES,
  write: true,
  input: z.strictObject({
    kind: PlaceKindSchema,
    name: nameField,
    parentId: id('the parent: a location for an area, an area for a container').optional(),
    details: details.optional(),
  }),
  output: z.object({ changeId: z.string(), place: PlaceOutSchema }),
  run: async (args, { actor }) => {
    const r = await createPlace(actor, args);
    const place = presentPlace(r.place);
    return {
      data: { changeId: r.changeId, place },
      text: `Created ${placeLine(place)}; ${changed(r.changeId)}`,
    };
  },
});

export const updatePlaceTool = defineTool({
  name: 'update_place',
  title: 'Update place',
  description:
    'Rename a place, change its details, or move an area to another location or a container to another area.',
  annotations: DESTRUCTIVE,
  write: true,
  input: z.strictObject({
    placeId: id('the place'),
    name: nameField.optional(),
    details: details.optional(),
    parentId: id('the new parent').optional(),
  }),
  output: z.object({ changeId: z.string(), place: PlaceOutSchema }),
  run: async ({ placeId, ...fields }, { actor }) => {
    const r = await updatePlace(actor, placeId, fields);
    const place = presentPlace(r.place);
    return {
      data: { changeId: r.changeId, place },
      text: `Updated ${placeLine(place)}; ${changed(r.changeId)}`,
    };
  },
});

export const deletePlaceTool = defineTool({
  name: 'delete_place',
  title: 'Delete place',
  description: 'Delete an empty place. A place that still holds places or items is CONFLICT.',
  annotations: DESTRUCTIVE,
  write: true,
  input: z.strictObject({ placeId: id('the place') }),
  output: z.object({ changeId: z.string() }),
  run: async ({ placeId }, { actor }) => {
    const { changeId } = await deletePlace(actor, placeId);
    return { data: { changeId }, text: `Deleted place ${placeId}; ${changed(changeId)}` };
  },
});

export const addItemsTool = defineTool({
  name: 'add_items',
  title: 'Add items',
  description:
    'Create 1 to 50 items in one change. placeId may be any place. captureIds turn captures (list_captures) into the item\'s photos; a capture becomes one item only. If any entry is invalid, nothing is created.',
  annotations: CREATES,
  write: true,
  input: z.strictObject({
    items: z
      .array(
        z.strictObject({
          name: nameField,
          placeId: id('a location, area or container').optional(),
          state: ItemStateSchema.optional(),
          ...itemFields,
          captureIds: z
            .array(z.string())
            .min(1)
            .max(10)
            .optional()
            .describe('1–10 capture IDs from list_captures; each becomes a photo of this item'),
        })
      )
      .min(1)
      .max(50),
  }),
  output: z.object({ changeId: z.string(), items: z.array(ItemOutSchema) }),
  run: async ({ items: entries }, { actor }) => {
    const r = await addItems(actor, entries);
    const items = r.items.map(presentItem);
    return {
      data: { changeId: r.changeId, items },
      text: [`Added ${items.length} items; ${changed(r.changeId)}`, ...items.map(itemLine)].join(
        '\n'
      ),
    };
  },
});

export const updateItemTool = defineTool({
  name: 'update_item',
  title: 'Update item',
  description:
    'Change item fields. To move an item use move_items; to change its state use set_item_state.',
  annotations: DESTRUCTIVE,
  write: true,
  input: z.strictObject({ itemId: id('the item'), name: nameField.optional(), ...itemFields }),
  output: z.object({ changeId: z.string(), item: ItemOutSchema }),
  run: async ({ itemId, ...fields }, { actor }) => {
    const r = await updateItem(actor, itemId, fields);
    const item = presentItem(r.item);
    return {
      data: { changeId: r.changeId, item },
      text: `Updated ${itemLine(item)}; ${changed(r.changeId)}`,
    };
  },
});

export const moveItemsTool = defineTool({
  name: 'move_items',
  title: 'Move items',
  description:
    'Move 1 to 100 items into one place in one change. If any ID is unknown, nothing moves.',
  annotations: DESTRUCTIVE,
  write: true,
  input: z.strictObject({
    itemIds: z.array(z.string()).min(1).max(100),
    toPlaceId: id('the destination: a location, area or container'),
  }),
  output: z.object({ changeId: z.string(), items: z.array(ItemOutSchema) }),
  run: async ({ itemIds, toPlaceId }, { actor }) => {
    const r = await moveItems(actor, itemIds, toPlaceId);
    const items = r.items.map(presentItem);
    return {
      data: { changeId: r.changeId, items },
      text: [`Moved ${items.length} items; ${changed(r.changeId)}`, ...items.map(itemLine)].join(
        '\n'
      ),
    };
  },
});

export const setItemStateTool = defineTool({
  name: 'set_item_state',
  title: 'Set item state',
  description:
    'Set an item to ACTIVE, LOANED, SOLD, DONATED, DISPOSED or UNKNOWN, with an optional note, counterparty and due date.',
  annotations: DESTRUCTIVE,
  write: true,
  input: z.strictObject({
    itemId: id('the item'),
    state: ItemStateSchema,
    note: z.string().max(10_000).optional(),
    counterparty: z.string().max(255).optional().describe('Who has it or bought it'),
    dueDate: z.string().optional().describe('YYYY-MM-DD'),
  }),
  output: z.object({ changeId: z.string(), item: ItemOutSchema }),
  run: async ({ itemId, ...s }, { actor }) => {
    const r = await setItemState(actor, itemId, s);
    const item = presentItem(r.item);
    return {
      data: { changeId: r.changeId, item },
      text: `${itemLine(item)} is now ${item.state}; ${changed(r.changeId)}`,
    };
  },
});

export const deleteItemTool = defineTool({
  name: 'delete_item',
  title: 'Delete item',
  description: 'Delete an item. undo_change restores it.',
  annotations: DESTRUCTIVE,
  write: true,
  input: z.strictObject({ itemId: id('the item') }),
  output: z.object({ changeId: z.string() }),
  run: async ({ itemId }, { actor }) => {
    const { changeId } = await deleteItem(actor, itemId);
    return { data: { changeId }, text: `Deleted item ${itemId}; ${changed(changeId)}` };
  },
});

/** Bytes from `base64` or from an https `url` (R20), exactly one of them. */
export async function inputBytes(a: {
  url?: string;
  base64?: string;
}): Promise<{ bytes: Uint8Array; contentType?: string }> {
  if ((a.url === undefined) === (a.base64 === undefined)) {
    throw new ToolError('INVALID_INPUT', 'give exactly one of url or base64', 'url');
  }
  if (a.base64 !== undefined) return { bytes: new Uint8Array(Buffer.from(a.base64, 'base64')) };
  const r = await safeFetch(a.url as string);
  return { bytes: r.bytes, contentType: r.contentType };
}

export const attachFileTool = defineTool({
  name: 'attach_file',
  title: 'Attach file',
  description:
    'Attach a photo or document (JPEG, PNG, WebP or PDF, at most 10 MB) to an item, from an https url or base64 bytes. Photos get a thumbnail.',
  annotations: FETCHES,
  write: true,
  input: z.strictObject({
    itemId: id('the item'),
    kind: z.enum(FILE_KINDS),
    url: z.string().optional().describe('https URL of the file'),
    base64: z.string().optional().describe('The file bytes, base64'),
    mimeType: z
      .string()
      .optional()
      .describe('image/jpeg, image/png, image/webp or application/pdf; must match the bytes'),
    filename: z.string().max(255).optional(),
  }),
  output: z.object({ changeId: z.string(), file: FileOutSchema }),
  run: async ({ itemId, kind, url, base64, mimeType, filename }, { actor }) => {
    const { bytes, contentType } = await inputBytes({ url, base64 });
    const r = await attachFile(actor, itemId, {
      kind,
      bytes,
      mimeType: mimeType ?? sniffMediaType(bytes) ?? contentType ?? 'application/octet-stream',
      filename,
    });
    const file = presentFile(r.file);
    return {
      data: { changeId: r.changeId, file },
      text: `Attached ${file.kind} [${file.id}] to item ${itemId}; ${changed(r.changeId)}`,
    };
  },
});

export const undoChangeTool = defineTool({
  name: 'undo_change',
  title: 'Undo change',
  description:
    'Reverse a change by its changeId. CONFLICT if it was already undone or its rows changed since.',
  annotations: DESTRUCTIVE,
  write: true,
  input: z.strictObject({ changeId: id('the change to reverse') }),
  output: z.object({ changeId: z.string() }),
  run: async ({ changeId }, { actor }) => {
    const r = await undoChange(actor, changeId);
    return {
      data: { changeId: r.changeId },
      text: `Undid ${changeId}; the undo is ${changed(r.changeId)}`,
    };
  },
});

export const WRITE_TOOLS = [
  createPlaceTool,
  updatePlaceTool,
  deletePlaceTool,
  addItemsTool,
  updateItemTool,
  moveItemsTool,
  setItemStateTool,
  deleteItemTool,
  attachFileTool,
  undoChangeTool,
];

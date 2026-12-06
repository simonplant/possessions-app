import type { McpServer } from '@modelcontextprotocol/server';
import { coverPhotoIds, photoThumbnailKeys } from '@/domain';
import { logWarning } from '@/lib/error-logger';
import { getStorageProvider } from '@/lib/storage';
import { ITEM_CARD_HTML, PLACE_GRID_HTML } from './views';

/** MCP Apps (extension io.modelcontextprotocol/ui): the place grid and the item card (R18). */
export const PLACE_GRID_URI = 'ui://possessions/place-grid.html';
export const ITEM_CARD_URI = 'ui://possessions/item-card.html';
export const APP_MIME = 'text/html;profile=mcp-app';
export const THUMBNAILS_KEY = 'possessions/thumbnails';
export const COVERS_KEY = 'possessions/covers';
export const COVER_CAP = 24;
export const ITEM_PHOTO_CAP = 8;

/** No external origins: everything the view shows arrives in the tool result. */
const RESOURCE_UI = { csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true };

const APPS = [
  {
    name: 'place-grid',
    uri: PLACE_GRID_URI,
    title: 'Place grid',
    description: 'A place or search result as a grid of item cards with photos',
    html: PLACE_GRID_HTML,
  },
  {
    name: 'item-card',
    uri: ITEM_CARD_URI,
    title: 'Item card',
    description: 'One item with its photos and details',
    html: ITEM_CARD_HTML,
  },
];

/** Tool `_meta` naming the view, in the current and the legacy flat form. */
export const toolUiMeta = (resourceUri: string) => ({
  ui: { resourceUri },
  'ui/resourceUri': resourceUri,
});

/** Lists and serves both views; identical for every principal. */
export function registerApps(server: McpServer): void {
  for (const app of APPS) {
    server.registerResource(
      app.name,
      app.uri,
      {
        title: app.title,
        description: app.description,
        mimeType: APP_MIME,
        _meta: { ui: RESOURCE_UI },
      },
      () => ({
        contents: [
          { uri: app.uri, mimeType: APP_MIME, text: app.html, _meta: { ui: RESOURCE_UI } },
        ],
      })
    );
  }
}

/**
 * The stored WebP thumbnails of the first `cap` of the user's photos among `fileIds` that have one, as
 * data URIs by file id. A blob that cannot be read is skipped: a thumbnail never fails the result.
 */
async function thumbnails(
  userId: string,
  fileIds: string[],
  cap: number
): Promise<Record<string, string>> {
  const keys = await photoThumbnailKeys(userId, fileIds);
  const chosen = fileIds.filter((id) => keys.has(id)).slice(0, cap);
  const storage = await getStorageProvider();
  const out: Record<string, string> = {};
  await Promise.all(
    chosen.map(async (fileId) => {
      try {
        const bytes = await storage.read(keys.get(fileId) as string);
        out[fileId] = `data:image/webp;base64,${bytes.toString('base64')}`;
      } catch {
        logWarning('photo thumbnail unreadable', {
          componentName: 'mcp-apps',
          metadata: { fileId },
        });
      }
    })
  );
  return out;
}

/** Result `_meta` for a grid: the cover thumbnail of each of the first COVER_CAP items that has one. */
export async function gridMeta(
  userId: string,
  itemIds: string[]
): Promise<Record<string, unknown>> {
  const covers = await coverPhotoIds(userId, itemIds.slice(0, COVER_CAP));
  const thumbs = await thumbnails(userId, [...covers.values()], COVER_CAP);
  const shown = [...covers].filter(([, fileId]) => fileId in thumbs);
  return { [THUMBNAILS_KEY]: thumbs, [COVERS_KEY]: Object.fromEntries(shown) };
}

/** Result `_meta` for one item: thumbnails of its first ITEM_PHOTO_CAP photos that have one. */
export async function itemMeta(
  userId: string,
  photoIds: string[]
): Promise<Record<string, unknown>> {
  return { [THUMBNAILS_KEY]: await thumbnails(userId, photoIds, ITEM_PHOTO_CAP) };
}

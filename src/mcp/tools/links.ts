import { z } from 'zod';
import { listCaptures } from '@/domain';
import { VIEW_KINDS } from '@/db/schema/links';
import { createCaptureLink, createViewLink } from '@/services/links';
import { NAME_MAX, TEXT_MAX, cleanText } from '../present';
import { CREATES, READ_ONLY, defineTool } from '../tool';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (what: string) => z.string().regex(UUID, 'must be a UUID').describe(`ID of ${what}`);

export const getViewLinkTool = defineTool({
  name: 'get_view_link',
  title: 'Get view link',
  description:
    'A read-only link to one view of the inventory that opens without sign-in: a place (id), an item (id), a search (query) or recent activity. It expires, and the user can revoke it in Settings. Share it with someone who needs to look, not edit.',
  annotations: READ_ONLY,
  write: false,
  input: z.strictObject({
    view: z.enum(VIEW_KINDS),
    id: uuid('the place (place view) or item (item view)').optional(),
    query: z.string().max(500).optional().describe('Words to search for (search view)'),
  }),
  output: z.object({ url: z.string(), view: z.enum(VIEW_KINDS), expiresAt: z.string() }),
  run: async (args, { principal }) => {
    const l = await createViewLink(principal, args);
    const expiresAt = l.expiresAt.toISOString();
    return {
      data: { url: l.url, view: l.view, expiresAt },
      text: `Read-only ${l.view} view: ${l.url} (expires ${expiresAt}; revocable in Settings)`,
    };
  },
});

export const createCaptureLinkTool = defineTool({
  name: 'create_capture_link',
  title: 'Create capture link',
  description:
    'A link the user opens on a phone to take photos without signing in. For an item (itemId) the photos are added to it. For a place (placeId) they wait as captures: list_captures lists them, analyze_photo with captureId identifies them, add_items with captureIds turns them into items. Give exactly one of itemId or placeId.',
  annotations: CREATES,
  write: true,
  input: z.strictObject({
    itemId: uuid('the item the photos are for').optional(),
    placeId: uuid('the location, area or container the photos are of').optional(),
  }),
  output: z.object({
    url: z.string(),
    target: z.object({
      kind: z.enum(['item', 'place']),
      id: z.string(),
      name: z.string(),
      path: z.string(),
    }),
    expiresAt: z.string(),
  }),
  run: async (args, { principal }) => {
    const l = await createCaptureLink(principal, args);
    const target = {
      ...l.target,
      name: cleanText(l.target.name, NAME_MAX),
      path: cleanText(l.target.path, TEXT_MAX),
    };
    const expiresAt = l.expiresAt.toISOString();
    return {
      data: { url: l.url, target, expiresAt },
      text: `Capture link for ${target.kind} ${target.name} [${target.id}]: ${l.url} (expires ${expiresAt})`,
    };
  },
});

const CaptureOut = z.object({
  id: z.string(),
  placeId: z.string(),
  createdAt: z.string(),
  mimeType: z.string(),
  size: z.number().int(),
  filename: z.string().nullable(),
});

export const listCapturesTool = defineTool({
  name: 'list_captures',
  title: 'List captures',
  description:
    "Photos uploaded through a place's capture link that are not yet items, oldest first. Pass each id to analyze_photo as captureId, then to add_items as captureIds. Follow nextCursor for more.",
  annotations: READ_ONLY,
  write: false,
  input: z.strictObject({
    placeId: z.string().describe('ID of the location, area or container'),
    since: z.string().optional().describe('ISO 8601 instant; captures uploaded at or after it'),
    cursor: z.string().optional().describe('nextCursor from the previous page'),
  }),
  output: z.object({ captures: z.array(CaptureOut), nextCursor: z.string().optional() }),
  run: async (q, { principal }) => {
    const r = await listCaptures(principal.userId, q);
    const captures = r.captures.map((c) => ({
      id: c.id,
      placeId: c.placeId,
      createdAt: c.createdAt.toISOString(),
      mimeType: c.mimeType,
      size: c.size,
      filename: c.filename === null ? null : cleanText(c.filename, NAME_MAX),
    }));
    const header = `${captures.length} capture${captures.length === 1 ? '' : 's'}${r.nextCursor ? `; more with cursor ${r.nextCursor}` : ''}`;
    return {
      data: r.nextCursor ? { captures, nextCursor: r.nextCursor } : { captures },
      text: [
        header,
        ...captures.map((c) => `${c.id} ${c.createdAt} ${c.filename ?? c.mimeType}`),
      ].join('\n'),
    };
  },
});

export const LINK_TOOLS = [getViewLinkTool, listCapturesTool, createCaptureLinkTool];

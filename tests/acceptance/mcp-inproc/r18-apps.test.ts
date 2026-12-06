import type { CallToolResult, Tool } from '@modelcontextprotocol/client';
import { png } from '../../support/links';
import { InprocAgent, boot } from '../../support/inproc-mcp';
import {
  ALL_TOOLS,
  APP_MIME,
  HANDSHAKE,
  ITEM_CARD,
  LEGACY,
  MODERN,
  PLACE_GRID,
  THUMBNAILS,
  UI_CAPABILITIES,
  UI_TOOLS,
  type ItemOut,
  type PlaceOut,
} from '../../support/mcp';

// R18 (intent/mcp-core/plan-w7.md, Tests that prove R18), in process over the route's exported handlers:
// tool `_meta` naming the ui:// resource, the `resources` capability, resources/list and resources/read,
// and the R9 result unchanged for a client with and without the io.modelcontextprotocol/ui extension.
// Every client below runs on both protocol revisions the harness speaks.

const APP = 'https://apps.inproc.example';
type Era = 'modern' | 'legacy';
const ERAS: Era[] = ['modern', 'legacy'];
const VERSION: Record<Era, string> = { modern: MODERN, legacy: LEGACY };

/** alice's clients: [era][declares the extension]. */
const clients: Record<Era, { ui: InprocAgent; plain: InprocAgent }> = {} as Record<
  Era,
  { ui: InprocAgent; plain: InprocAgent }
>;
let bob: InprocAgent;
let userId: string;

beforeAll(async () => {
  await boot({ NEXT_PUBLIC_APP_URL: APP, MCP_RATE_LIMIT_PER_MINUTE: '100000' });
  const first = await InprocAgent.connect({ capabilities: UI_CAPABILITIES });
  userId = first.userId;
  clients.modern = { ui: first, plain: await InprocAgent.connect({ userId }) };
  clients.legacy = {
    ui: await InprocAgent.connect({ userId, era: 'legacy', capabilities: UI_CAPABILITIES }),
    plain: await InprocAgent.connect({ userId, era: 'legacy' }),
  };
  bob = await InprocAgent.connect({ capabilities: UI_CAPABILITIES });
});
afterAll(async () => {
  for (const era of ERAS) {
    await clients[era]?.ui.close();
    await clients[era]?.plain.close();
  }
  await bob?.close();
});

const CASES: Array<[Era, 'ui' | 'plain']> = ERAS.flatMap((era) =>
  (['ui', 'plain'] as const).map((c): [Era, 'ui' | 'plain'] => [era, c])
);

const uiMeta = (t: Tool) => {
  const meta = (t._meta ?? {}) as Record<string, unknown>;
  const ui = (meta.ui ?? {}) as { resourceUri?: unknown };
  return { ui: ui.resourceUri ?? null, flat: meta['ui/resourceUri'] ?? null };
};

describe('R18 harness', () => {
  test('R19 the clients negotiate both revisions', () => {
    for (const era of ERAS) {
      expect({ era, ui: clients[era].ui.protocolVersion(), plain: clients[era].plain.protocolVersion() }).toEqual({
        era,
        ui: VERSION[era],
        plain: VERSION[era],
      });
    }
  });
});

describe('R18 tools/list _meta', () => {
  test.each(CASES)(
    'R18 %s client (%s): get_place, search_items → place grid; get_item → item card; no other tool has _meta.ui',
    async (era, kind) => {
      const tools = await clients[era][kind].listTools();
      expect(tools.map((t) => t.name).sort()).toEqual([...ALL_TOOLS].sort());
      for (const t of tools) {
        const want = UI_TOOLS[t.name] ?? null;
        expect({ tool: t.name, ...uiMeta(t) }).toEqual({ tool: t.name, ui: want, flat: want });
      }
    }
  );
});

describe('R18 R19 the resources capability', () => {
  // server/discover on 2026-07-28; the initialize result on 2025-11-25.
  test.each(ERAS)('R18 %s: the server advertises tools and resources', async (era) => {
    const caps = await clients[era].ui.serverCapabilities();
    expect({ era, tools: caps?.tools !== undefined, resources: caps?.resources !== undefined }).toEqual({
      era,
      tools: true,
      resources: true,
    });
  });
});

describe('R18 resources/list and resources/read', () => {
  test.each(ERAS)('R18 %s: resources/list is exactly the two ui:// resources, MIME text/html;profile=mcp-app', async (era) => {
    const listed = await clients[era].ui.listResources();
    expect(listed.map((r) => ({ uri: r.uri, mimeType: r.mimeType })).sort((a, b) => a.uri.localeCompare(b.uri))).toEqual([
      { uri: ITEM_CARD, mimeType: APP_MIME },
      { uri: PLACE_GRID, mimeType: APP_MIME },
    ]);
  });

  test.each(ERAS.flatMap((era) => [PLACE_GRID, ITEM_CARD].map((uri): [Era, string] => [era, uri])))(
    'R18 %s: resources/read %s → one self-contained HTML document with an empty CSP and prefersBorder',
    async (era, uri) => {
      const { contents } = await clients[era].ui.readResource(uri);
      expect(contents.length).toBe(1);
      const doc = contents[0] as { uri: string; mimeType?: string; text?: unknown; _meta?: Record<string, unknown> };
      expect({ uri: doc.uri, mimeType: doc.mimeType, text: typeof doc.text }).toEqual({
        uri,
        mimeType: APP_MIME,
        text: 'string',
      });
      const html = doc.text as string;
      // inferred: "one HTML document" opens with a doctype.
      expect(/^\s*<!doctype html>/i.test(html)).toBe(true);
      // inferred: the MCP Apps resource metadata rides on the content item (`contents[0]._meta.ui`).
      const ui = (doc._meta?.ui ?? {}) as { csp?: unknown; prefersBorder?: unknown };
      expect({ csp: ui.csp, prefersBorder: ui.prefersBorder }).toEqual({
        csp: { connectDomains: [], resourceDomains: [] },
        prefersBorder: true,
      });
      expect({
        httpUrl: /https?:\/\//i.test(html),
        scriptSrc: /<script[^>]*\ssrc\s*=/i.test(html),
        link: /<link\b/i.test(html),
      }).toEqual({ httpUrl: false, scriptSrc: false, link: false });
      for (const method of HANDSHAKE) expect({ uri, method, named: html.includes(method) }).toEqual({ uri, method, named: true });
    }
  );

  test.each([PLACE_GRID, ITEM_CARD])('R18 R2 %s is byte-identical for two different users', async (uri) => {
    const a = (await clients.modern.ui.readResource(uri)).contents[0] as { text?: string };
    const b = (await bob.readResource(uri)).contents[0] as { text?: string };
    expect(typeof a.text).toBe('string');
    expect(b.text).toBe(a.text);
  });

  test.each(ERAS)('R18 %s: a known ui:// URI reads; an unknown one is an error', async (era) => {
    const known = await clients[era].ui.readResource(PLACE_GRID);
    expect(known.contents.length).toBe(1);
    await expect(clients[era].ui.readResource('ui://possessions/nope.html')).rejects.toThrow();
  });
});

describe('R18 R9 the result is the same with and without the extension', () => {
  let place: PlaceOut;
  let item: ItemOut;
  let photoId: string;
  beforeAll(async () => {
    const a = clients.modern.plain;
    place = (await a.ok<{ place: PlaceOut }>('create_place', { kind: 'location', name: 'Apps shelf' })).place;
    item = (
      await a.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Apps camera', placeId: place.id, category: 'Photo' }] })
    ).items[0];
    photoId = (
      await a.ok<{ file: { id: string } }>('attach_file', {
        itemId: item.id,
        kind: 'photo',
        base64: Buffer.from(await png({ r: 10, g: 120, b: 220 })).toString('base64'),
        mimeType: 'image/png',
      })
    ).file.id;
  });

  const calls: Array<[string, () => Record<string, unknown>]> = [
    ['get_place', () => ({ placeId: place.id })],
    ['search_items', () => ({ query: 'Apps camera' })],
    ['get_item', () => ({ itemId: item.id })],
  ];
  const cases = ERAS.flatMap((era) => calls.map(([tool, args]): [Era, string, () => Record<string, unknown>] => [era, tool, args]));

  test.each(cases)(
    'R18 R9 %s %s: byte-identical content and structuredContent; no thumbnail in either; both carry _meta thumbnails',
    async (era, tool, args) => {
      const withUi: CallToolResult = await clients[era].ui.call(tool, args());
      const without: CallToolResult = await clients[era].plain.call(tool, args());
      expect({ ui: withUi.isError ?? false, plain: without.isError ?? false }).toEqual({ ui: false, plain: false });
      expect(JSON.stringify(withUi.content)).toBe(JSON.stringify(without.content));
      expect(JSON.stringify(withUi.structuredContent)).toBe(JSON.stringify(without.structuredContent));
      // plan-w7.md: `_meta` is outside content and structuredContent, so the model never sees a data URI.
      expect(JSON.stringify([withUi.content, withUi.structuredContent]).includes('data:image')).toBe(false);
      // plan-w7.md: `_meta` is sent to every client; the photographed item's thumbnail is in it.
      for (const r of [withUi, without]) {
        const thumbs = (r._meta?.[THUMBNAILS] ?? {}) as Record<string, string>;
        expect(Object.keys(thumbs)).toContain(photoId);
      }
    }
  );
});

describe('R18 R2a scopes', () => {
  test('R2a R18 a read-only key calls the three tools and gets thumbnails; read and write keys read resources', async () => {
    const owner = clients.modern.plain;
    const place = (await owner.ok<{ place: PlaceOut }>('create_place', { kind: 'location', name: 'Scope shelf' })).place;
    const item = (await owner.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Scope lens', placeId: place.id }] }))
      .items[0];
    const { file } = await owner.ok<{ file: { id: string } }>('attach_file', {
      itemId: item.id,
      kind: 'photo',
      base64: Buffer.from(await png({ r: 90, g: 40, b: 160 })).toString('base64'),
      mimeType: 'image/png',
    });

    const reader = await InprocAgent.connect({ userId, scope: 'read', capabilities: UI_CAPABILITIES });
    const writer = await InprocAgent.connect({ userId, scope: 'write', capabilities: UI_CAPABILITIES });
    const calls: Array<[string, Record<string, unknown>]> = [
      ['get_place', { placeId: place.id }],
      ['search_items', { query: 'Scope lens' }],
      ['get_item', { itemId: item.id }],
    ];
    for (const [tool, args] of calls) {
      const r = await reader.call(tool, args);
      const thumbs = (r._meta?.[THUMBNAILS] ?? {}) as Record<string, string>;
      expect({ tool, isError: r.isError ?? false, thumbnail: file.id in thumbs }).toEqual({
        tool,
        isError: false,
        thumbnail: true,
      });
    }
    for (const [scope, a] of [
      ['read', reader],
      ['write', writer],
    ] as const) {
      const listed = (await a.listResources()).map((r) => r.uri).sort();
      const read = (await a.readResource(ITEM_CARD)).contents.length;
      expect({ scope, listed, read }).toEqual({ scope, listed: [ITEM_CARD, PLACE_GRID], read: 1 });
    }
    await reader.close();
    await writer.close();
  });
});

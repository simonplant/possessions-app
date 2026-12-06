import { Session } from '../../support/client';
import {
  ALL_TOOLS,
  APP_MIME,
  Agent,
  HANDSHAKE,
  ITEM_CARD,
  PLACE_GRID,
  UI_CAPABILITIES,
  UI_TOOLS,
  challenge,
  createKey,
  rawMcp,
} from '../../support/mcp';

// R18 against `next start` (intent/mcp-core/plan-w7.md, Tests that prove R18): tool `_meta` names the
// ui:// resource on both revisions, the server advertises `resources`, resources/list and resources/read
// serve the two MCP Apps documents, and an unauthenticated resources request is 401 like every MCP request.

let owner: Session;
let other: Session;
const agents: Agent[] = [];
const connect = async (s: Session, opts: Parameters<typeof Agent.connect>[1]) => {
  const a = await Agent.connect(s, opts);
  agents.push(a);
  return a;
};

beforeAll(async () => {
  owner = await Session.newUser();
  other = await Session.newUser();
});
afterAll(async () => {
  for (const a of agents) await a.close();
});

const ERAS = ['modern', 'legacy'] as const;

describe('R18 tools/list _meta', () => {
  test.each(ERAS)('R18 %s: the three tools name their ui:// resource; no other tool has _meta.ui', async (era) => {
    const a = await connect(owner, { era, capabilities: UI_CAPABILITIES });
    const tools = await a.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...ALL_TOOLS].sort());
    for (const t of tools) {
      const meta = (t._meta ?? {}) as Record<string, unknown>;
      const ui = (meta.ui ?? {}) as { resourceUri?: unknown };
      const want = UI_TOOLS[t.name] ?? null;
      expect({ tool: t.name, ui: ui.resourceUri ?? null, flat: meta['ui/resourceUri'] ?? null }).toEqual({
        tool: t.name,
        ui: want,
        flat: want,
      });
    }
  });
});

describe('R18 resources', () => {
  test.each(ERAS)('R18 %s: capabilities advertise resources; resources/list is exactly the two documents', async (era) => {
    const a = await connect(owner, { era, capabilities: UI_CAPABILITIES });
    const caps = await a.serverCapabilities();
    expect({ era, resources: caps?.resources !== undefined }).toEqual({ era, resources: true });
    const listed = await a.listResources();
    expect(listed.map((r) => ({ uri: r.uri, mimeType: r.mimeType })).sort((x, y) => x.uri.localeCompare(y.uri))).toEqual([
      { uri: ITEM_CARD, mimeType: APP_MIME },
      { uri: PLACE_GRID, mimeType: APP_MIME },
    ]);
  });

  test.each([PLACE_GRID, ITEM_CARD])(
    'R18 resources/read %s: one self-contained HTML document, empty CSP, prefersBorder, the same for two users',
    async (uri) => {
      const a = await connect(owner, { era: 'modern', capabilities: UI_CAPABILITIES });
      const b = await connect(other, { era: 'legacy' });
      const { contents } = await a.readResource(uri);
      expect(contents.length).toBe(1);
      const doc = contents[0] as { uri: string; mimeType?: string; text?: unknown; _meta?: Record<string, unknown> };
      expect({ uri: doc.uri, mimeType: doc.mimeType, text: typeof doc.text }).toEqual({
        uri,
        mimeType: APP_MIME,
        text: 'string',
      });
      const html = doc.text as string;
      // inferred: "one HTML document" opens with a doctype; the metadata rides on `contents[0]._meta.ui`.
      expect(/^\s*<!doctype html>/i.test(html)).toBe(true);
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
      const theirs = (await b.readResource(uri)).contents[0] as { text?: unknown };
      expect(theirs.text).toBe(html);
    }
  );

  test('R2a R18 a read-only key lists and reads the resources', async () => {
    const a = await connect(owner, { era: 'modern', scope: 'read' });
    expect((await a.listResources()).map((r) => r.uri).sort()).toEqual([ITEM_CARD, PLACE_GRID]);
    expect((await a.readResource(PLACE_GRID)).contents.length).toBe(1);
  });
});

describe('R1 R18 resources requests need a token', () => {
  const bodies: Array<[string, unknown]> = [
    ['resources/list', { jsonrpc: '2.0', id: 2, method: 'resources/list', params: {} }],
    ['resources/read', { jsonrpc: '2.0', id: 3, method: 'resources/read', params: { uri: PLACE_GRID } }],
  ];

  test.each(bodies)('R1 R18 unauthenticated %s → 401 with the exact challenge', async (label, body) => {
    const res = await rawMcp({}, body);
    await res.arrayBuffer();
    expect({ label, status: res.status, challenge: res.headers.get('www-authenticate') }).toEqual({
      label,
      status: 401,
      challenge: challenge(),
    });
  });

  test.each(bodies)('R18 %s with a live key → 200 and a result', async (label, body) => {
    const { key } = await createKey(owner, 'read');
    const res = await rawMcp({ authorization: `Bearer ${key}` }, body);
    const text = await res.text();
    const sse = (res.headers.get('content-type') ?? '').includes('text/event-stream');
    const json = sse ? (text.split('\n').find((l) => l.startsWith('data:')) ?? 'data:{}').slice(5) : text || '{}';
    const msg = JSON.parse(json) as { result?: unknown; error?: unknown };
    expect({ label, status: res.status, result: msg.result !== undefined, error: msg.error ?? null }).toEqual({
      label,
      status: 200,
      result: true,
      error: null,
    });
  });
});

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type {
  CallToolResult,
  ClientCapabilities,
  Progress,
  ReadResourceResult,
  Resource,
  ServerCapabilities,
  Tool,
} from '@modelcontextprotocol/client';
import { Client as LegacyClient } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport as LegacyTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Session, baseUrl } from './client';

/**
 * MCP clients for e2e tests (intent/mcp-core/plan-w3.md, Interface). `Agent` speaks to `/api/mcp` with an
 * API key minted through `POST /api/api-keys`. The test server runs MCP_RATE_LIMIT_PER_MINUTE=5 (R10), so
 * an agent moves to a fresh key of the same user and scope every CALLS_PER_KEY tool calls; each call
 * reports the key it used (R3).
 */
export const CALLS_PER_KEY = 5;
export const MODERN = '2026-07-28';
export const LEGACY = '2025-11-25';

/** APP_URL: the test server's NEXT_PUBLIC_APP_URL (tests/support/global-setup.ts). */
export const appUrl = () => baseUrl();
export const mcpUrl = () => `${baseUrl()}/api/mcp`;
export const resourceMetadataUrl = () => `${appUrl()}/.well-known/oauth-protected-resource`;
/** R1 / R11: the exact 401 challenge. */
export const challenge = () =>
  `Bearer resource_metadata="${resourceMetadataUrl()}", scope="inventory:read inventory:write"`;
/** R2a: `_meta["mcp/www_authenticate"]` on a FORBIDDEN write. */
// inferred: resource_metadata ("…" in the plan) is the same URL the 401 challenge carries.
export const insufficientScope = () =>
  `Bearer error="insufficient_scope", scope="inventory:read inventory:write", resource_metadata="${resourceMetadataUrl()}"`;

export const READ_TOOLS = [
  'search_items',
  'get_item',
  'list_places',
  'get_place',
  'get_history',
  'inventory_summary',
] as const;
export const WRITE_TOOLS = [
  'create_place',
  'update_place',
  'delete_place',
  'add_items',
  'update_item',
  'move_items',
  'set_item_state',
  'delete_item',
  'attach_file',
  'undo_change',
] as const;
/**
 * plan-w6.md, MCP tools: view and capture links. Kept apart from READ_TOOLS / WRITE_TOOLS, whose loops
 * hold R6 reads and R7 inventory writes (changeId, undo).
 */
// inferred: create_capture_link needs inventory:write (plan: "write") but writes no history row and
// returns no changeId (its output is `{ url, target, expiresAt }`), so it is not an R4 write tool.
export const LINK_READ_TOOLS = ['get_view_link', 'list_captures'] as const;
export const LINK_WRITE_TOOLS = ['create_capture_link'] as const;
export const ALL_TOOLS = [
  ...READ_TOOLS,
  ...WRITE_TOOLS,
  'analyze_photo',
  ...LINK_READ_TOOLS,
  ...LINK_WRITE_TOOLS,
] as const;
export type ToolName = (typeof ALL_TOOLS)[number];

/** CONTRACT, Tools: the four annotations of each tool. */
export type Annotations = {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
};
const READ_ANN: Annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};
const CREATE_ANN: Annotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};
const FETCH_ANN: Annotations = { ...CREATE_ANN, openWorldHint: true };
const DESTRUCTIVE_ANN: Annotations = { ...CREATE_ANN, destructiveHint: true };
export const ANNOTATIONS: Record<ToolName, Annotations> = {
  search_items: READ_ANN,
  get_item: READ_ANN,
  list_places: READ_ANN,
  get_place: READ_ANN,
  get_history: READ_ANN,
  inventory_summary: READ_ANN,
  create_place: CREATE_ANN,
  add_items: CREATE_ANN,
  attach_file: FETCH_ANN,
  analyze_photo: FETCH_ANN,
  update_place: DESTRUCTIVE_ANN,
  update_item: DESTRUCTIVE_ANN,
  move_items: DESTRUCTIVE_ANN,
  set_item_state: DESTRUCTIVE_ANN,
  delete_item: DESTRUCTIVE_ANN,
  delete_place: DESTRUCTIVE_ANN,
  undo_change: DESTRUCTIVE_ANN,
  get_view_link: READ_ANN,
  list_captures: READ_ANN,
  create_capture_link: CREATE_ANN,
};

/** intent/mcp-core/plan-w7.md, Tool and resource metadata (R18). */
export const UI_EXTENSION = 'io.modelcontextprotocol/ui';
export const APP_MIME = 'text/html;profile=mcp-app';
export const PLACE_GRID = 'ui://possessions/place-grid.html';
export const ITEM_CARD = 'ui://possessions/item-card.html';
export const UI_TOOLS: Record<string, string> = {
  get_place: PLACE_GRID,
  search_items: PLACE_GRID,
  get_item: ITEM_CARD,
};
/** A client that declares the MCP Apps extension. */
export const UI_CAPABILITIES: ClientCapabilities = {
  extensions: { [UI_EXTENSION]: { mimeTypes: [APP_MIME] } },
};
/** plan-w7.md, Photos for the view: result `_meta` keys. */
export const THUMBNAILS = 'possessions/thumbnails';
export const COVERS = 'possessions/covers';
export const COVER_CAP = 24;
export const ITEM_PHOTO_CAP = 8;
/** The view's postMessage methods (plan-w7.md, Starting point). */
// inferred: the methods the view itself handles or sends; tool-input may be ignored by a view.
export const HANDSHAKE = [
  'ui/initialize',
  'ui/notifications/initialized',
  'ui/notifications/tool-result',
  'ui/open-link',
  'ui/notifications/size-changed',
];

export type KeyScope = 'read' | 'write' | 'read_write';
export type ApiKey = { id: string; key: string; name: string; scope: KeyScope };

/** Creates an API key for the signed-in session's user (docs/ARCHITECTURE.md, Web routes). */
export async function createKey(
  s: Session,
  scope: KeyScope = 'read_write',
  extra: { expiresInDays?: number; name?: string } = {}
): Promise<ApiKey> {
  const name = extra.name ?? `e2e ${scope} ${crypto.randomUUID().slice(0, 8)}`;
  const res = await s.json('/api/api-keys', 'POST', {
    name,
    scope,
    ...(extra.expiresInDays ? { expiresInDays: extra.expiresInDays } : {}),
  });
  if (res.status !== 201) throw new Error(`POST /api/api-keys ${res.status}: ${await res.text()}`);
  const { data } = (await res.json()) as { data: { id: string; key: string } };
  return { id: data.id, key: data.key, name, scope };
}

export async function revokeKey(s: Session, id: string): Promise<void> {
  const res = await s.fetch(`/api/api-keys/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`DELETE /api/api-keys/${id} ${res.status}: ${await res.text()}`);
}

export type ToolError = {
  code: string;
  message: string;
  field?: string;
  retryAfterSeconds?: number;
};
export type Call = { result: CallToolResult; key: ApiKey };

type Era = 'modern' | 'legacy';

/** Text of every `text` content block, joined. */
export const contentText = (r: CallToolResult) =>
  r.content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');

export class Agent {
  private key!: ApiKey;
  private used = 0;
  private client!: Client | LegacyClient;
  private readonly ip = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 254) + 1).join('.')}`;

  private constructor(
    readonly session: Session,
    readonly scope: KeyScope,
    readonly era: Era,
    private readonly capabilities: ClientCapabilities
  ) {}

  /**
   * A connected agent for `session`'s user; `era` picks the modern (2026-07-28) or the 2025-11-25 client;
   * `capabilities` are the client capabilities it declares.
   */
  static async connect(
    session: Session,
    opts: { scope?: KeyScope; era?: Era; key?: ApiKey; capabilities?: ClientCapabilities } = {}
  ): Promise<Agent> {
    const a = new Agent(
      session,
      opts.scope ?? opts.key?.scope ?? 'read_write',
      opts.era ?? 'modern',
      opts.capabilities ?? {}
    );
    a.key = opts.key ?? (await createKey(session, a.scope));
    await a.open();
    return a;
  }

  get currentKey(): ApiKey {
    return this.key;
  }

  private readonly authedFetch = (url: string | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set('authorization', `Bearer ${this.key.key}`);
    headers.set('x-forwarded-for', this.ip);
    return fetch(url, { ...init, headers });
  };

  private async open() {
    const url = new URL(mcpUrl());
    if (this.era === 'modern') {
      const client = new Client(
        { name: 'possessions-e2e', version: '1.0.0' },
        { versionNegotiation: { mode: { pin: MODERN } }, capabilities: this.capabilities }
      );
      await client.connect(new StreamableHTTPClientTransport(url, { fetch: this.authedFetch }));
      this.client = client;
    } else {
      const client = new LegacyClient(
        { name: 'possessions-e2e-legacy', version: '1.0.0' },
        { capabilities: this.capabilities }
      );
      await client.connect(new LegacyTransport(url, { fetch: this.authedFetch }));
      this.client = client;
    }
    // Primes the clients' output-schema validation: every later structuredContent is checked against it.
    await this.listTools();
  }

  async close() {
    await this.client.close();
  }

  protocolVersion(): string | undefined {
    return this.client instanceof Client
      ? this.client.getNegotiatedProtocolVersion()
      : (this.client.transport as LegacyTransport | undefined)?.protocolVersion;
  }

  instructions(): string | undefined {
    return this.client.getInstructions();
  }

  async discoverInstructions(): Promise<string | undefined> {
    if (!(this.client instanceof Client))
      throw new Error('server/discover is a 2026-07-28 request');
    return (await this.client.discover()).instructions;
  }

  async listTools(): Promise<Tool[]> {
    return (await this.client.listTools()).tools as Tool[];
  }

  /** The server's capabilities: `server/discover` on 2026-07-28, the `initialize` result on 2025-11-25. */
  async serverCapabilities(): Promise<ServerCapabilities | undefined> {
    if (this.client instanceof Client) return (await this.client.discover()).capabilities;
    return this.client.getServerCapabilities() as ServerCapabilities | undefined;
  }

  async listResources(): Promise<Resource[]> {
    return (await this.client.listResources()).resources as Resource[];
  }

  async readResource(uri: string): Promise<ReadResourceResult> {
    return (await this.client.readResource({ uri })) as ReadResourceResult;
  }

  private queue: Promise<void> = Promise.resolve();

  /** Calls run one at a time, so the key a call reports is the key it was sent with. */
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn);
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  /** One `tools/call`, on a key that has budget left. */
  call(
    name: ToolName,
    args: Record<string, unknown>,
    opts: { onprogress?: (p: Progress) => void } = {}
  ): Promise<Call> {
    return this.serial(() => this.send(name, args, opts));
  }

  /** A `tools/call` for a name that is not one of the twenty tools. */
  callUnlisted(name: string, args: Record<string, unknown>): Promise<Call> {
    return this.serial(() => this.send(name, args, {}));
  }

  private async send(
    name: string,
    args: Record<string, unknown>,
    opts: { onprogress?: (p: Progress) => void }
  ): Promise<Call> {
    if (this.used >= CALLS_PER_KEY) {
      this.key = await createKey(this.session, this.scope);
      this.used = 0;
    }
    this.used++;
    const key = this.key;
    const params = { name, arguments: args };
    const options = opts.onprogress ? { onprogress: opts.onprogress } : undefined;
    const result = (
      this.client instanceof Client
        ? await this.client.callTool(params, options)
        : await this.client.callTool(params, undefined, options)
    ) as CallToolResult;
    return { result, key };
  }

  /** A call that must succeed; returns its structuredContent. */
  async ok<T = Record<string, unknown>>(name: ToolName, args: Record<string, unknown>): Promise<T> {
    const { result } = await this.call(name, args);
    if (result.isError) {
      throw new Error(
        `${name} failed: ${JSON.stringify(result.structuredContent ?? result.content)}`
      );
    }
    return result.structuredContent as T;
  }

  /** A call that must fail with a tool error (R9); returns `structuredContent` and the raw result. */
  async err(
    name: ToolName,
    args: Record<string, unknown>
  ): Promise<ToolError & { raw: CallToolResult }> {
    const { result } = await this.call(name, args);
    if (!result.isError) {
      throw new Error(
        `${name} succeeded, expected a tool error: ${JSON.stringify(result.structuredContent)}`
      );
    }
    return { ...(result.structuredContent as ToolError), raw: result };
  }
}

// Output shapes (plan-w3.md, Tools). Fields the plan leaves open are `unknown`.
export type ItemState = 'ACTIVE' | 'LOANED' | 'SOLD' | 'DONATED' | 'DISPOSED' | 'UNKNOWN';
export type PlaceOut = {
  id: string;
  kind: 'location' | 'area' | 'container';
  name: string;
  parentId: string | null;
  path: string;
  webUrl: string;
  description?: unknown;
};
export type PlaceTreeOut = Array<PlaceOut & { itemCount: number; children: PlaceTreeOut }>;
export type FileOut = {
  id: string;
  kind: string;
  url: string;
  thumbnailUrl?: string | null;
  filename?: unknown;
};
export type ItemOut = {
  id: string;
  name: string;
  description?: unknown;
  category?: unknown;
  quantity?: number;
  value?: number | null;
  notes?: unknown;
  state: ItemState;
  stateNote?: unknown;
  counterparty?: unknown;
  dueDate?: unknown;
  placeId?: string | null;
  path: string;
  webUrl: string;
};
export type ItemDetail = ItemOut & { photos: FileOut[]; documents: FileOut[] };
export type ChangeOut = {
  changeId: string;
  kind: string;
  summary?: unknown;
  actorType: 'user' | 'agent';
  principalId: string;
  clientName: string;
  createdAt: string;
  entities: Array<{ entity: string; entityId: string; name?: string }>;
};

/** Every change the agent's user can see, newest first, following nextCursor. */
export async function allHistory(
  a: Pick<Agent, 'ok'>,
  q: Record<string, unknown> = {}
): Promise<ChangeOut[]> {
  const out: ChangeOut[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 100; page++) {
    const res = await a.ok<{ changes: ChangeOut[]; nextCursor?: string | null }>('get_history', {
      ...q,
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    out.push(...res.changes);
    cursor = res.nextCursor ?? undefined;
    if (!cursor) return out;
  }
  throw new Error('get_history paged more than 100 times');
}

/** Drops `updatedAt` and orders id-bearing arrays by id, for before/after comparison (R4). */
export function normalize(v: unknown): unknown {
  if (Array.isArray(v)) {
    const xs = v.map(normalize);
    const hasIds = xs.every(
      (x) => typeof x === 'object' && x !== null && typeof (x as { id?: unknown }).id === 'string'
    );
    return hasIds
      ? [...xs].sort((p, q) => {
          const a = (p as { id: string }).id;
          const b = (q as { id: string }).id;
          return a < b ? -1 : a > b ? 1 : 0;
        })
      : xs;
  }
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(
    Object.entries(v)
      .filter(([k]) => k !== 'updatedAt')
      .map(([k, x]) => [k, normalize(x)])
  );
}

export type Seed = {
  home: PlaceOut;
  garage: PlaceOut;
  office: PlaceOut;
  bin3: PlaceOut;
  cabin: PlaceOut;
  drill: ItemOut;
  lamp: ItemOut;
};

/** Home › Garage › Bin 3, Home › Office, Cabin; Drill in Bin 3, Lamp in Office. Seven calls. */
export async function seed(a: Pick<Agent, 'ok'>, tag = ''): Promise<Seed> {
  const place = async (kind: string, name: string, parentId?: string) =>
    (
      await a.ok<{ place: PlaceOut }>('create_place', {
        kind,
        name,
        ...(parentId ? { parentId } : {}),
      })
    ).place;
  const home = await place('location', `Home${tag}`);
  const garage = await place('area', 'Garage', home.id);
  const office = await place('area', 'Office', home.id);
  const bin3 = await place('container', 'Bin 3', garage.id);
  const cabin = await place('location', `Cabin${tag}`);
  const {
    items: [drill],
  } = await a.ok<{ items: ItemOut[] }>('add_items', {
    items: [{ name: `Drill${tag}`, placeId: bin3.id, category: 'Tools', value: 120 }],
  });
  const {
    items: [lamp],
  } = await a.ok<{ items: ItemOut[] }>('add_items', {
    items: [{ name: `Lamp${tag}`, placeId: office.id, category: 'Lighting', value: 40 }],
  });
  return { home, garage, office, bin3, cabin, drill, lamp };
}

/** 1×1 PNG and a minimal PDF, as base64. */
export const PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
export const PDF_B64 = Buffer.from(
  '%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n',
  'latin1'
).toString('base64');

/** A raw JSON-RPC POST to /api/mcp, for header-level checks (R1, R19). */
export function rawMcp(headers: Record<string, string>, body?: unknown): Promise<Response> {
  return fetch(mcpUrl(), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': LEGACY,
      ...headers,
    },
    body: JSON.stringify(
      body ?? {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: LEGACY,
          capabilities: {},
          clientInfo: { name: 'possessions-e2e-raw', version: '1.0.0' },
        },
      }
    ),
  });
}

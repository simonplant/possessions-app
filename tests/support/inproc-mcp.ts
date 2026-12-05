import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { CallToolResult, Progress, Tool } from '@modelcontextprotocol/client';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/client/validators/ajv';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { apiKeys } from '@/db/schema';
import { ApiKeyService } from '@/services/api-key';
import { createTestUser } from './users';
import { MODERN, type ApiKey, type KeyScope, type ToolError, type ToolName } from './mcp';

/**
 * MCP in process (plan-w3.md, Interface): the `GET`/`POST`/`DELETE` handlers exported by
 * src/app/api/mcp/route.ts receive real `Request`s built by the MCP client, with the real domain and
 * possessions_test behind them. No Next server. Keys are minted through ApiKeyService for a
 * createTestUser() user, as `POST /api/api-keys` does.
 *
 * `boot(env)` sets the environment, then imports the route, so env read at module load or per call
 * both see it. Jest gives each test file its own module registry.
 */
type Handler = (req: Request) => Promise<Response>;
type Route = { GET: Handler; POST: Handler; DELETE: Handler };

const validator = new AjvJsonSchemaValidator();
let route: Route | undefined;
let origin = '';

export async function boot(env: Record<string, string>): Promise<void> {
  Object.assign(process.env, env);
  origin = new URL(env.NEXT_PUBLIC_APP_URL).origin;
  route = (await import('@/app/api/mcp/route')) as unknown as Route;
}

export const appOrigin = () => origin;
export const mcpUrl = () => `${origin}/api/mcp`;
export const challenge = () =>
  `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="inventory:read inventory:write"`;
export const insufficientScope = () =>
  `Bearer error="insufficient_scope", scope="inventory:read inventory:write", resource_metadata="${origin}/.well-known/oauth-protected-resource"`;

/** Hands a request to the route's export for its method. */
export async function dispatch(input: string | URL | Request, init?: RequestInit) {
  if (!route) throw new Error('boot() first');
  const req = input instanceof Request ? input : new Request(input, init);
  const handler = route[req.method as keyof Route];
  if (!handler) return new Response(null, { status: 405 });
  return handler(req);
}

export async function mintKey(userId: string, scope: KeyScope = 'read_write'): Promise<ApiKey> {
  const name = `inproc ${scope} ${crypto.randomUUID().slice(0, 8)}`;
  const k = await new ApiKeyService(db).generateKey({ userId, name, scope });
  return { id: k.id, key: k.key, name, scope };
}

export async function revoke(key: ApiKey, userId: string) {
  await new ApiKeyService(db).revokeKey(key.id, userId);
}

export async function expire(key: ApiKey) {
  await db
    .update(apiKeys)
    .set({ expiresAt: new Date(Date.now() - 2 * 86_400_000) })
    .where(eq(apiKeys.id, key.id));
}

const INIT = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'possessions-inproc-raw', version: '1.0.0' },
  },
};

/** A raw JSON-RPC POST, for header-level checks (R1, R19). */
export function rawPost(headers: Record<string, string>, body: unknown = INIT) {
  return dispatch(mcpUrl(), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-11-25',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

export type RpcMessage = {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: CallToolResult;
  error?: { code: number; message: string };
};

/**
 * One stateless 2025-11-25 `tools/call` sent as raw JSON-RPC, so `params` may be any shape and every
 * message the server sends back (JSON or SSE) is seen, notifications included.
 */
export async function rawToolsCall(
  key: string,
  params: unknown,
  headers: Record<string, string> = {}
): Promise<{ status: number; messages: RpcMessage[] }> {
  const res = await rawPost(
    { authorization: `Bearer ${key}`, ...headers },
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params }
  );
  const text = await res.text();
  const sse = (res.headers.get('content-type') ?? '').includes('text/event-stream');
  const messages = sse
    ? text
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .filter((l) => l.length > 0)
        .map((l) => JSON.parse(l) as RpcMessage)
    : text
      ? [JSON.parse(text) as RpcMessage]
      : [];
  return { status: res.status, messages };
}

export class InprocAgent {
  private constructor(
    readonly userId: string,
    readonly key: ApiKey,
    private readonly client: Client
  ) {}

  /** A connected 2026-07-28 client for `userId` (a fresh user when omitted) on a newly minted key. */
  static async connect(
    opts: { userId?: string; scope?: KeyScope; key?: ApiKey } = {}
  ): Promise<InprocAgent> {
    const userId = opts.userId ?? (await createTestUser()).userId;
    const key = opts.key ?? (await mintKey(userId, opts.scope));
    const authed = (url: string | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set('authorization', `Bearer ${key.key}`);
      return dispatch(url, { ...init, headers });
    };
    const client = new Client(
      { name: 'possessions-inproc', version: '1.0.0' },
      { versionNegotiation: { mode: { pin: MODERN } } }
    );
    await client.connect(new StreamableHTTPClientTransport(new URL(mcpUrl()), { fetch: authed }));
    const a = new InprocAgent(userId, key, client);
    // Primes the client's output-schema validation: every later structuredContent is checked against it.
    await a.listTools();
    return a;
  }

  close() {
    return this.client.close();
  }

  instructions() {
    return this.client.getInstructions();
  }

  /** `server/discover` (2026-07-28). */
  async discoverInstructions(): Promise<string | undefined> {
    return (await this.client.discover()).instructions;
  }

  private schemas = new Map<string, Tool['outputSchema']>();

  async listTools(): Promise<Tool[]> {
    const tools = (await this.client.listTools()).tools as Tool[];
    for (const t of tools) this.schemas.set(t.name, t.outputSchema);
    return tools;
  }

  /** Whether `value` conforms to `name`'s outputSchema as listed. */
  conforms(name: string, value: unknown): boolean {
    const schema = this.schemas.get(name);
    if (!schema) throw new Error(`no outputSchema listed for ${name}`);
    return validator.getValidator(schema as Parameters<typeof validator.getValidator>[0])(value)
      .valid;
  }

  /**
   * One `tools/call`. Its structuredContent, success or error, must conform to the tool's outputSchema
   * from tools/list (CONTRACT, Tools; plan-w3.md, Errors); a result that does not throws.
   */
  async call(
    name: ToolName | string,
    args: Record<string, unknown>,
    opts: { onprogress?: (p: Progress) => void } = {}
  ): Promise<CallToolResult> {
    const result = (await this.client.callTool(
      { name, arguments: args },
      opts.onprogress ? { onprogress: opts.onprogress } : undefined
    )) as CallToolResult;
    const schema = this.schemas.get(name);
    if (schema) {
      const check = validator.getValidator(schema as Parameters<typeof validator.getValidator>[0])(
        result.structuredContent
      );
      if (!check.valid) {
        throw new Error(
          `${name} structuredContent does not conform to its outputSchema: ${check.errorMessage} ` +
            JSON.stringify(result.structuredContent)
        );
      }
    }
    return result;
  }

  async ok<T = Record<string, unknown>>(name: ToolName, args: Record<string, unknown>): Promise<T> {
    const r = await this.call(name, args);
    if (r.isError) throw new Error(`${name} failed: ${JSON.stringify(r.structuredContent)}`);
    return r.structuredContent as T;
  }

  async err(
    name: ToolName,
    args: Record<string, unknown>
  ): Promise<ToolError & { raw: CallToolResult }> {
    const r = await this.call(name, args);
    if (!r.isError) {
      throw new Error(
        `${name} succeeded, expected an error: ${JSON.stringify(r.structuredContent)}`
      );
    }
    return { ...(r.structuredContent as ToolError), raw: r };
  }
}

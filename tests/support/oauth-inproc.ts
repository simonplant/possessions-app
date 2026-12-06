import dns from 'node:dns';
import tls from 'node:tls';
import { createHash, randomBytes } from 'node:crypto';
import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { InprocAgent, boot } from './inproc-mcp';
import { setRequest, written } from './next-headers-fake';
import type { FakeNetwork } from './fake-network';
import { withTestSql } from './sql';

/**
 * OAuth in process (plan-w4.md, Tests → In process): the W4 route handlers receive real NextRequests
 * with possessions_test behind them; the decision route sees an Auth.js session cookie minted with
 * `encode` (as r21-nul-input.test.ts does) through the `next/headers` fake; CIMD fetches reach the fake
 * network through the dns/tls spies (as r20-attach-url.test.ts does). No proxy runs in process.
 */
export const APP = 'https://inventory.inproc.example';
export const RESOURCE = `${APP}/api/mcp`;
export const OAUTH_COOKIE = '__Host-possessions-oauth';
const SECRET = 'inproc-oauth-auth-secret-0123456789abcdef';

type Handler = (req: NextRequest) => Promise<Response>;
type RouteModule = Partial<Record<'GET' | 'POST' | 'DELETE' | 'OPTIONS', Handler>>;

/**
 * The W4 routes (plan-w4.md, Files), required after boot() set the env. `jest.requireActual` with a
 * literal keeps each route in Jest's dependency graph, so Stryker's related-test selection reaches
 * src/services/oauth, while type-check does not need the modules to exist.
 */
const ROUTES = {
  register: () => jest.requireActual<RouteModule>('@/app/api/oauth/register/route'),
  authorize: () => jest.requireActual<RouteModule>('@/app/api/oauth/authorize/route'),
  decision: () => jest.requireActual<RouteModule>('@/app/api/oauth/authorize/decision/route'),
  token: () => jest.requireActual<RouteModule>('@/app/api/oauth/token/route'),
  revoke: () => jest.requireActual<RouteModule>('@/app/api/oauth/revoke/route'),
};
export type RouteName = keyof typeof ROUTES;

export async function bootOAuth(env: Record<string, string> = {}) {
  process.env.AUTH_SECRET = SECRET;
  await boot({ NEXT_PUBLIC_APP_URL: APP, MCP_RATE_LIMIT_PER_MINUTE: '100000', ...env });
}

export async function call(
  name: RouteName,
  path: string,
  init: { method?: string; headers?: Record<string, string>; body?: string | URLSearchParams } = {}
): Promise<Response> {
  const req = new NextRequest(new URL(path, APP), {
    method: init.method ?? 'GET',
    headers: init.headers,
    body: init.body,
  });
  setRequest(req);
  const handler = ROUTES[name]()[req.method as keyof RouteModule];
  if (!handler) throw new Error(`${name} route exports no ${req.method}`);
  return handler(req);
}

export const sha256hex = (s: string) => createHash('sha256').update(s).digest('hex');
export function pkce() {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

export async function json(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { unparsed: text };
  }
}

/** An Auth.js session cookie for `userId`, under both cookie names Auth.js may read. */
export async function sessionCookie(userId: string) {
  const token = { sub: userId, id: userId, email: `${userId}@example.test`, name: 'Inproc' };
  const parts: string[] = [];
  for (const name of ['authjs.session-token', '__Secure-authjs.session-token']) {
    parts.push(`${name}=${await encode({ token, secret: SECRET, salt: name })}`);
  }
  return parts.join('; ');
}

// ---- Clients ------------------------------------------------------------------------------------

export async function registerDcr(meta: Record<string, unknown>) {
  const res = await call('register', '/api/oauth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(meta),
  });
  const body = await json(res);
  if (res.status !== 201) throw new Error(`register ${res.status}: ${JSON.stringify(body)}`);
  return body as { client_id: string; client_name: string; redirect_uris: string[] };
}

// ---- Authorization ------------------------------------------------------------------------------

export type Params = Record<string, string | undefined>;
export const authorizeParams = (clientId: string, redirectUri: string, challenge: string, o: Params = {}): Params => ({
  response_type: 'code',
  client_id: clientId,
  redirect_uri: redirectUri,
  code_challenge: challenge,
  code_challenge_method: 'S256',
  resource: RESOURCE,
  scope: 'inventory:read inventory:write',
  state: `st-${crypto.randomUUID()}`,
  ...o,
});

export function authorize(params: Params) {
  const q = new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string] => e[1] !== undefined)
  );
  return call('authorize', `/api/oauth/authorize?${q}`);
}

/** The consent handle and csrf an authorize 302 hands the browser. */
export function pendingOf(res: Response): { handle: string; csrf: string } {
  const loc = new URL(res.headers.get('location') ?? 'x:', APP);
  const header = res.headers
    .getSetCookie()
    .find((c) => c.startsWith(`${OAUTH_COOKIE}=`))
    ?.split(';')[0]
    .slice(OAUTH_COOKIE.length + 1);
  const recorded = written.find((c) => c.name === OAUTH_COOKIE)?.value;
  return { handle: loc.searchParams.get('request') ?? '', csrf: header ?? recorded ?? '' };
}

/** The signed-in browser posts the consent form: hidden request and csrf, and the pressed button. */
export async function decide(
  userId: string,
  pending: { handle: string; csrf: string },
  decision: 'approve' | 'deny' = 'approve'
) {
  return call('decision', '/api/oauth/authorize/decision', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      origin: APP,
      cookie: `${OAUTH_COOKIE}=${pending.csrf}; ${await sessionCookie(userId)}`,
    },
    body: new URLSearchParams({ request: pending.handle, csrf: pending.csrf, decision }),
  });
}

export function tokenCall(params: Record<string, string>) {
  return call('token', '/api/oauth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
}

export function revokeCall(params: Record<string, string>) {
  return call('revoke', '/api/oauth/revoke', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
}

export type Tokens = { access_token: string; refresh_token: string; expires_in: number; scope: string; token_type: string };

/**
 * Authorize → approve as `userId` → exchange. The approval posts no scope field, so the grant holds
 * inventory:read (plan-w4.md: write only when ticked; the field is the page's, not seen in process).
 */
export async function connect(userId: string, clientId: string, redirectUri: string, o: Params = {}) {
  const { verifier, challenge } = pkce();
  const params = authorizeParams(clientId, redirectUri, challenge, o);
  const auth = await authorize(params);
  if (auth.status !== 302) throw new Error(`authorize ${auth.status}: ${await auth.text()}`);
  const pending = pendingOf(auth);
  const decision = await decide(userId, pending);
  const loc = new URL(decision.headers.get('location') ?? 'x:');
  const code = loc.searchParams.get('code') ?? '';
  if (decision.status !== 303 || !code) throw new Error(`decision ${decision.status} ${loc.href}`);
  const started = Date.now();
  const res = await tokenCall({
    grant_type: 'authorization_code',
    client_id: clientId,
    code,
    code_verifier: verifier,
    redirect_uri: params.redirect_uri ?? '',
  });
  const body = await json(res);
  if (res.status !== 200) throw new Error(`token ${res.status}: ${JSON.stringify(body)}`);
  return { tokens: body as unknown as Tokens, code, verifier, pending, params, decision: loc, started };
}

export const refreshCall = (clientId: string, refreshToken: string) =>
  tokenCall({ grant_type: 'refresh_token', client_id: clientId, refresh_token: refreshToken });

/** An MCP client on an `oat_` token (the agent harness sends whatever bearer it is handed). */
export const tokenAgent = (userId: string, accessToken: string) =>
  InprocAgent.connect({ userId, key: { id: 'oauth', key: accessToken, name: 'oauth', scope: 'read_write' } });

export const grantOf = (accessToken: string) =>
  withTestSql(async (sql) => {
    const [row] = await sql<Array<{ id: string; client_name: string; scopes: string[]; revoked_reason: string | null }>>`
      select g.id, g.client_name, g.scopes, g.revoked_reason
      from oauth_grants g join oauth_access_tokens t on t.grant_id = g.id
      where t.token_hash = ${sha256hex(accessToken)}`;
    return row;
  });

/** A grant's revocation state by id (rows found before the grant was revoked). */
export const revokedReason = (grantId: string) =>
  withTestSql(async (sql) => {
    const [row] = await sql<Array<{ revoked_reason: string | null }>>`
      select revoked_reason from oauth_grants where id = ${grantId}`;
    return row?.revoked_reason;
  });

/** The grant an authorization code was issued for. */
export const grantIdOfCode = (code: string) =>
  withTestSql(async (sql) => {
    const [row] = await sql<Array<{ grant_id: string }>>`
      select grant_id from oauth_codes where code_hash = ${sha256hex(code)}`;
    return row?.grant_id;
  });

// ---- The network boundary -----------------------------------------------------------------------

type LookupCb = (err: Error | null, address?: unknown, family?: number) => void;

/** Routes the default safe-fetch's dns.lookup and tls.connect to `net`, as r20-attach-url.test.ts. */
export function installFakeNetwork(net: FakeNetwork) {
  const lookupVia = async (hostname: string, opts: unknown) => {
    const all = typeof opts === 'object' && opts !== null && (opts as { all?: boolean }).all;
    const answers = await net.resolve(hostname);
    return all ? answers : answers[0];
  };
  jest
    .spyOn(dns.promises, 'lookup')
    .mockImplementation(((h: string, o?: unknown) => lookupVia(h, o)) as unknown as typeof dns.promises.lookup);
  jest.spyOn(dns, 'lookup').mockImplementation(((h: string, o: unknown, cb?: LookupCb) => {
    const done = (typeof o === 'function' ? o : cb) as LookupCb;
    lookupVia(h, typeof o === 'function' ? {} : o).then(
      (r) =>
        Array.isArray(r)
          ? done(null, r)
          : done(null, (r as { address: string }).address, (r as { family: number }).family),
      (e: Error) => done(e)
    );
  }) as unknown as typeof dns.lookup);
  const realConnect = tls.connect.bind(tls) as (...args: unknown[]) => tls.TLSSocket;
  let inner = false;
  jest.spyOn(tls, 'connect').mockImplementation(((...args: unknown[]) => {
    if (inner) return realConnect(...args);
    inner = true;
    try {
      return net.connect(args[0] as tls.ConnectionOptions);
    } finally {
      inner = false;
    }
  }) as unknown as typeof tls.connect);
}

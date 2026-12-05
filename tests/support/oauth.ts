import { createHash, randomBytes } from 'node:crypto';
import {
  Client,
  StreamableHTTPClientTransport,
  auth,
  discoverOAuthServerInfo,
  validateAuthorizationResponseIssuer,
  type CallToolResult,
  type OAuthClientProvider,
} from '@modelcontextprotocol/client';
import { Client as LegacyClient } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport as LegacyTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Session, baseUrl } from './client';
import { MODERN, mcpUrl, rawMcp, type ToolError } from './mcp';
import { withTestSql } from './sql';

/**
 * OAuth e2e helpers (intent/mcp-core/plan-w4.md, Interface). The issuer is APP_URL; the one protected
 * resource is `<APP_URL>/api/mcp`. Each flow sends its own `x-forwarded-for` (`/api/oauth/*` is limited
 * per IP). The browser is a `Session`; the OAuth client is plain fetch or the MCP client SDK.
 */
export const issuer = () => baseUrl();
export const resource = () => `${baseUrl()}/api/mcp`;
export const SCOPES = 'inventory:read inventory:write';
/** A loopback redirect (RFC 8252), as Claude Code and other local clients register. */
export const LOOPBACK_REDIRECT = 'http://127.0.0.1:53123/callback';
export const WEB_REDIRECT = 'https://client.example/oauth/callback';

/** RFC 7636 Appendix B. */
export const RFC7636 = {
  verifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
  challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
};

export const sha256hex = (s: string) => createHash('sha256').update(s).digest('hex');
export function pkce() {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}
export const freshIp = () =>
  `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 254) + 1).join('.')}`;

/** `fetch` that sends `ip` as the forwarded address and never follows redirects. */
export function fetchAs(ip: string) {
  return (url: string | URL, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set('x-forwarded-for', ip);
    return fetch(url, { ...init, headers, redirect: 'manual' });
  };
}

const at = (path: string) => `${baseUrl()}${path}`;

export type JsonResponse<T = Record<string, unknown>> = {
  status: number;
  headers: Headers;
  body: T;
};
async function asJson<T>(res: Response): Promise<JsonResponse<T>> {
  const text = await res.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = { unparsed: text };
  }
  return { status: res.status, headers: res.headers, body: body as T };
}

// ---- DCR ----------------------------------------------------------------------------------------

export type Registered = {
  client_id: string;
  client_id_issued_at: number;
  client_name: string;
  redirect_uris: string[];
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: string;
};

export async function postRegister(
  ip: string,
  body: unknown,
  contentType = 'application/json'
): Promise<JsonResponse> {
  const res = await fetchAs(ip)(at('/api/oauth/register'), {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return asJson(res);
}

export async function registerClient(
  ip: string,
  meta: Record<string, unknown> = {}
): Promise<Registered> {
  const res = await postRegister(ip, {
    client_name: `Test client ${crypto.randomUUID().slice(0, 8)}`,
    redirect_uris: [LOOPBACK_REDIRECT],
    ...meta,
  });
  if (res.status !== 201) throw new Error(`register ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body as unknown as Registered;
}

// ---- Token and revocation -----------------------------------------------------------------------

export type Tokens = {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
};

/** A form-urlencoded token request; pairs allow repeated parameters. */
export async function tokenRequest(
  ip: string,
  params: Record<string, string> | Array<[string, string]>
): Promise<JsonResponse> {
  const res = await fetchAs(ip)(at('/api/oauth/token'), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  return asJson(res);
}

export async function revokeRequest(
  ip: string,
  params: Record<string, string>
): Promise<JsonResponse> {
  const res = await fetchAs(ip)(at('/api/oauth/revoke'), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  return asJson(res);
}

export async function refresh(ip: string, clientId: string, refreshToken: string) {
  return tokenRequest(ip, {
    grant_type: 'refresh_token',
    client_id: clientId,
    refresh_token: refreshToken,
  });
}

// ---- Authorization, consent, decision -----------------------------------------------------------

export type AuthorizeParams = Record<string, string | undefined>;

export function authorizePath(params: AuthorizeParams | Array<[string, string]>): string {
  const q = Array.isArray(params)
    ? new URLSearchParams(params)
    : new URLSearchParams(
        Object.entries(params).filter((e): e is [string, string] => e[1] !== undefined)
      );
  return `/api/oauth/authorize?${q}`;
}

/** The parameters of a valid authorization request for `client`, overridable per test. */
export function authorizeParams(
  client: Pick<Registered, 'client_id' | 'redirect_uris'>,
  challenge: string,
  overrides: AuthorizeParams = {}
): AuthorizeParams {
  return {
    response_type: 'code',
    client_id: client.client_id,
    redirect_uri: client.redirect_uris[0],
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: resource(),
    scope: SCOPES,
    state: `st-${crypto.randomUUID()}`,
    ...overrides,
  };
}

export const OAUTH_COOKIE = '__Host-possessions-oauth';

export type FormField = { tag: 'input' | 'button'; type: string; name: string; value: string; checked: boolean };
export type ParsedForm = { action: string; method: string; fields: FormField[] };

const decode = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z][\w:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  const inner = tag.replace(/^<\w+/, '').replace(/\/?>$/, '');
  for (let m = re.exec(inner); m; m = re.exec(inner)) {
    out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return out;
}

/** The consent page's form: its action and every input and button. */
export function parseForm(html: string): ParsedForm {
  const form = /<form\b[^>]*>/i.exec(html);
  if (!form) throw new Error(`no <form> on the page: ${html.slice(0, 500)}`);
  const f = attrs(form[0]);
  const fields: FormField[] = [];
  for (const m of html.matchAll(/<(input|button)\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if (!a.name) continue;
    const tag = m[1].toLowerCase() as 'input' | 'button';
    fields.push({
      tag,
      type: (a.type ?? (tag === 'button' ? 'submit' : 'text')).toLowerCase(),
      name: a.name,
      value: a.value ?? (a.type === 'checkbox' ? 'on' : ''),
      checked: 'checked' in a,
    });
  }
  return { action: f.action ?? '', method: (f.method ?? 'get').toLowerCase(), fields };
}

/**
 * Visible text of a page: no scripts, styles or comments (React's `<!-- -->` text separators); inline
 * tags vanish so `<b>host</b>:<b>port</b>` reads `host:port`; other tags become a space; entities
 * decoded; whitespace collapsed.
 */
export const pageText = (html: string) =>
  decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<\/?(?:span|strong|b|i|em|code|a|small|mark|abbr|time|kbd|samp|var)\b[^>]*>/gi, '')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();

// inferred: the write checkbox is the checkbox whose name or value names `inventory:write` (the plan
// names the scope, not the field).
export const isWriteBox = (f: FormField) =>
  f.type === 'checkbox' && (f.name.includes('inventory:write') || f.value.includes('inventory:write'));

/** A submit control: a `<button>` (submit by default) or an `<input type="submit">`. */
export const isSubmit = (f: FormField) => f.type === 'submit';

/** The decision values the form's submit controls named `decision` carry. */
export const decisions = (form: ParsedForm) =>
  form.fields.filter((f) => isSubmit(f) && f.name === 'decision').map((f) => f.value);

/** The body a browser submits for `decision`: hidden fields, ticked boxes, the pressed button. */
export function formBody(
  form: ParsedForm,
  decision: 'approve' | 'deny',
  opts: { untickWrite?: boolean; override?: Record<string, string | undefined> } = {}
): URLSearchParams {
  const body = new URLSearchParams();
  for (const f of form.fields) {
    if (isSubmit(f) || f.type === 'button' || f.type === 'reset') continue;
    if (f.type === 'checkbox' && (!f.checked || (opts.untickWrite && isWriteBox(f)))) continue;
    if (opts.override && f.name in opts.override) continue;
    body.append(f.name, f.value);
  }
  const button = form.fields.find(
    (f) => isSubmit(f) && f.name === 'decision' && f.value === decision
  );
  if (!button) throw new Error(`no decision=${decision} button on the consent form`);
  body.append(button.name, button.value);
  for (const [k, v] of Object.entries(opts.override ?? {})) if (v !== undefined) body.set(k, v);
  return body;
}

export type Pending = {
  /** The authorize response: 302 to the consent page. */
  authorize: Response;
  consentPath: string;
  handle: string;
  /** The `__Host-possessions-oauth` value the browser now holds. */
  csrfCookie: string;
  setCookie: string;
  params: AuthorizeParams;
};

/** The browser opens the authorization URL; the server answers 302 to the consent page. */
export async function startAuthorization(browser: Session, params: AuthorizeParams): Promise<Pending> {
  const res = await browser.fetch(authorizePath(params));
  const loc = res.headers.get('location');
  if (res.status !== 302 || !loc) {
    throw new Error(`authorize ${res.status} ${loc ?? ''}: ${(await res.text()).slice(0, 300)}`);
  }
  const url = new URL(loc, baseUrl());
  const setCookie = res.headers.getSetCookie().find((c) => c.startsWith(`${OAUTH_COOKIE}=`)) ?? '';
  return {
    authorize: res,
    consentPath: `${url.pathname}${url.search}`,
    handle: url.searchParams.get('request') ?? '',
    csrfCookie: setCookie.split(';')[0].slice(OAUTH_COOKIE.length + 1),
    setCookie,
    params,
  };
}

export async function consentPage(browser: Session, p: Pick<Pending, 'consentPath'>) {
  const res = await browser.fetch(p.consentPath);
  const html = await res.text();
  return { res, html, text: pageText(html) };
}

export async function postDecision(
  browser: Session,
  body: URLSearchParams,
  headers: Record<string, string> = { origin: new URL(baseUrl()).origin }
): Promise<Response> {
  return browser.fetch('/api/oauth/authorize/decision', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body,
  });
}

/** The authorization response a 3xx carries: redirect target and its query. */
export function callback(res: Response): { target: string; query: URLSearchParams } {
  const loc = res.headers.get('location');
  if (!loc) throw new Error(`no Location on ${res.status}`);
  const u = new URL(loc);
  return { target: `${u.origin}${u.pathname}`, query: u.searchParams };
}

/** RFC 9207: the SDK's check of `iss` against the AS metadata's issuer. Returns the error, if any. */
export function issProblem(iss: string | null): string | null {
  try {
    validateAuthorizationResponseIssuer({
      iss: iss ?? undefined,
      expectedIssuer: issuer(),
      issParameterSupported: true,
    });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

export type Approved = {
  pending: Pending;
  code: string;
  state: string | null;
  iss: string | null;
  verifier: string;
  redirectUri: string;
};

/** Authorize → consent page → approve; returns the code. The browser must be signed in. */
export async function approve(
  browser: Session,
  client: Pick<Registered, 'client_id' | 'redirect_uris'>,
  opts: { overrides?: AuthorizeParams; untickWrite?: boolean } = {}
): Promise<Approved> {
  const { verifier, challenge } = pkce();
  const params = authorizeParams(client, challenge, opts.overrides);
  const pending = await startAuthorization(browser, params);
  const page = await consentPage(browser, pending);
  if (page.res.status !== 200) throw new Error(`consent page ${page.res.status}`);
  const res = await postDecision(
    browser,
    formBody(parseForm(page.html), 'approve', { untickWrite: opts.untickWrite })
  );
  if (res.status !== 303) throw new Error(`decision ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const { query } = callback(res);
  return {
    pending,
    code: query.get('code') ?? '',
    state: query.get('state'),
    iss: query.get('iss'),
    verifier,
    redirectUri: params.redirect_uri ?? '',
  };
}

export async function exchange(ip: string, clientId: string, a: Approved, extra: Record<string, string> = {}) {
  return tokenRequest(ip, {
    grant_type: 'authorization_code',
    client_id: clientId,
    code: a.code,
    code_verifier: a.verifier,
    redirect_uri: a.redirectUri,
    ...extra,
  });
}

/** A registered client, an approved code and its tokens, for tests that start from a live grant. */
export async function connected(
  browser: Session,
  opts: { untickWrite?: boolean; client?: Registered } = {}
) {
  const ip = freshIp();
  const client = opts.client ?? (await registerClient(ip));
  const approved = await approve(browser, client, { untickWrite: opts.untickWrite });
  const res = await exchange(ip, client.client_id, approved);
  if (res.status !== 200) throw new Error(`token ${res.status}: ${JSON.stringify(res.body)}`);
  return { ip, client, approved, tokens: res.body as unknown as Tokens };
}

// ---- Rows (plan-w4.md, Schema), for state no route shows and for row edits ------------------------

export type GrantRow = {
  id: string;
  client_id: string;
  client_name: string;
  scopes: string[];
  resource: string;
  revoked_at: Date | null;
  revoked_reason: string | null;
};

/** Every grant of the account signed in as `email`. */
export const grantsOf = (email: string) =>
  withTestSql((sql) =>
    sql<GrantRow[]>`
      select g.id, g.client_id, g.client_name, g.scopes, g.resource, g.revoked_at, g.revoked_reason
      from oauth_grants g join users u on u.id = g.user_id
      where u.email = ${email}
      order by g.created_at`.then((rows) => [...rows])
  );

/** The grant an access token belongs to, found by the token's SHA-256 hex. */
export const grantOfAccessToken = (token: string) =>
  withTestSql(async (sql) => {
    const [row] = await sql<GrantRow[]>`
      select g.id, g.client_id, g.client_name, g.scopes, g.resource, g.revoked_at, g.revoked_reason
      from oauth_grants g join oauth_access_tokens t on t.grant_id = g.id
      where t.token_hash = ${sha256hex(token)}`;
    return row;
  });

export const expireAccessToken = (token: string) =>
  withTestSql(
    (sql) =>
      sql`update oauth_access_tokens set expires_at = now() - interval '1 minute'
          where token_hash = ${sha256hex(token)}`
  );

// ---- MCP with a bearer token --------------------------------------------------------------------

export const mcpWith = (token: string) => rawMcp({ authorization: `Bearer ${token}` });

/** An MCP client on a bearer token; `era` picks 2026-07-28 or the 2025-11-25 SDK. */
export class TokenAgent {
  private constructor(private readonly client: Client | LegacyClient) {}

  static async connect(token: string, era: 'modern' | 'legacy' = 'modern'): Promise<TokenAgent> {
    const ip = freshIp();
    const authed = (url: string | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set('authorization', `Bearer ${token}`);
      headers.set('x-forwarded-for', ip);
      return fetch(url, { ...init, headers });
    };
    const url = new URL(mcpUrl());
    if (era === 'modern') {
      const c = new Client(
        { name: 'possessions-e2e-oauth', version: '1.0.0' },
        { versionNegotiation: { mode: { pin: MODERN } } }
      );
      await c.connect(new StreamableHTTPClientTransport(url, { fetch: authed }));
      return new TokenAgent(c);
    }
    const c = new LegacyClient({ name: 'possessions-e2e-oauth-legacy', version: '1.0.0' });
    await c.connect(new LegacyTransport(url, { fetch: authed }));
    return new TokenAgent(c);
  }

  async listTools() {
    return (await this.client.listTools()).tools;
  }

  async call(name: string, args: Record<string, unknown>): Promise<CallToolResult> {
    return (await this.client.callTool({ name, arguments: args })) as CallToolResult;
  }

  async ok<T = Record<string, unknown>>(name: string, args: Record<string, unknown>): Promise<T> {
    const r = await this.call(name, args);
    if (r.isError) throw new Error(`${name} failed: ${JSON.stringify(r.structuredContent)}`);
    return r.structuredContent as T;
  }

  async err(name: string, args: Record<string, unknown>): Promise<ToolError & { raw: CallToolResult }> {
    const r = await this.call(name, args);
    if (!r.isError) throw new Error(`${name} succeeded: ${JSON.stringify(r.structuredContent)}`);
    return { ...(r.structuredContent as ToolError), raw: r };
  }

  close() {
    return this.client.close();
  }
}

// ---- The MCP client SDK as the OAuth client ------------------------------------------------------

type ClientInfo = Awaited<ReturnType<OAuthClientProvider['clientInformation']>>;
type StoredTokens = Awaited<ReturnType<OAuthClientProvider['tokens']>>;

/** An in-memory OAuthClientProvider for a loopback client that registers through DCR. */
export class TestProvider implements OAuthClientProvider {
  info: ClientInfo;
  saved: StoredTokens;
  verifier = '';
  authorizationUrl?: URL;
  readonly sentState = `sdk-${crypto.randomUUID()}`;

  constructor(readonly clientName: string) {}

  get redirectUrl() {
    return LOOPBACK_REDIRECT;
  }
  get clientMetadata() {
    return {
      client_name: this.clientName,
      redirect_uris: [LOOPBACK_REDIRECT],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    };
  }
  state() {
    return this.sentState;
  }
  clientInformation() {
    return this.info;
  }
  saveClientInformation(i: NonNullable<ClientInfo>) {
    this.info = i;
  }
  tokens() {
    return this.saved;
  }
  saveTokens(t: NonNullable<StoredTokens>) {
    this.saved = t;
  }
  redirectToAuthorization(url: URL) {
    this.authorizationUrl = url;
  }
  saveCodeVerifier(v: string) {
    this.verifier = v;
  }
  codeVerifier() {
    return this.verifier;
  }
}

export { auth as sdkAuth, discoverOAuthServerInfo };

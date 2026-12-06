import { DNS, startFakeNetwork, type FakeNetwork } from '../../support/fake-network';
import { withTestSql } from '../../support/sql';
import { createTestUser } from '../../support/users';
import {
  authorize,
  authorizeParams,
  bootOAuth,
  connect,
  decide,
  grantOf,
  installFakeNetwork,
  json,
  pendingOf,
  pkce,
  refreshCall,
  sha256hex,
  tokenAgent,
  tokenCall,
  type Params,
} from '../../support/oauth-inproc';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// R12 + R20 Client ID Metadata Documents (plan-w4.md, Interface → Clients → CIMD, CIMD cache): the
// document is fetched through the default safe-fetch (maxRedirects 0, ≤ 5120 bytes, 5 s, Accept
// application/json), validated, and cached in oauth_clients for its clamped max-age. Every failure is the
// 400 page with no redirect, and nothing is stored. The token endpoint never fetches.

let net: FakeNetwork;
let userId: string;

beforeAll(async () => {
  net = await startFakeNetwork();
  installFakeNetwork(net);
  await bootOAuth();
  userId = (await createTestUser()).userId;
});
afterEach(() => {
  net.dns = { ...DNS };
  net.unserveAll();
  net.requests.length = 0;
  net.accepts.length = 0;
  net.connects.length = 0;
});
afterAll(async () => {
  await net?.close();
  jest.restoreAllMocks();
});

/** A fresh document path, so no test sees another's cache row. */
const fresh = (name: string) => `/oauth/${name}-${crypto.randomUUID().slice(0, 8)}.json`;
const urlOf = (path: string) => `https://files.example${path}`;

// The shape of Claude Code's document, https://claude.ai/oauth/claude-code-client-metadata (plan-w4.md,
// Starting point: `none`, loopback redirects without a port), served where its client_id is its URL.
// inferred: the fields beyond client_id, redirect_uris and token_endpoint_auth_method.
const claudeCode = (id: string) => ({
  client_id: id,
  client_name: 'Claude Code',
  client_uri: 'https://claude.ai',
  redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback'],
  grant_types: ['authorization_code', 'refresh_token'],
  response_types: ['code'],
  token_endpoint_auth_method: 'none',
});
const CHATGPT_REDIRECT = 'https://chatgpt.com/connector_platform_oauth_redirect';
// The shape of ChatGPT's document, https://chatgpt.com/oauth/client.json (plan-w4.md, Starting point:
// private_key_jwt declared, none and private_key_jwt supported).
// inferred: redirect_uris, jwks_uri and logo_uri values.
const chatgpt = (id: string) => ({
  client_id: id,
  client_name: 'ChatGPT',
  redirect_uris: [CHATGPT_REDIRECT],
  grant_types: ['authorization_code', 'refresh_token'],
  response_types: ['code'],
  token_endpoint_auth_method: 'private_key_jwt',
  token_endpoint_auth_methods_supported: ['none', 'private_key_jwt'],
  jwks_uri: 'https://chatgpt.com/oauth/jwks.json',
  logo_uri: 'https://files.example/logo.png',
});

/** Serves `doc` as JSON with max-age=3600 unless `headers` says otherwise; a null header is omitted. */
const serve = (path: string, doc: unknown, headers: Record<string, string | null> = {}, status = 200) =>
  net.serve(path, {
    status,
    headers: Object.fromEntries(
      Object.entries({ 'content-type': 'application/json', 'cache-control': 'max-age=3600', ...headers }).filter(
        (e): e is [string, string] => e[1] !== null
      )
    ),
    body: typeof doc === 'string' ? doc : JSON.stringify(doc),
  });

const omit = (o: Record<string, unknown>, key: string) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));

const fetchesOf = (path: string) => net.requests.filter((r) => r.path === path);

type ClientRow = { kind: string; name: string; redirect_uris: string[]; metadata_expires_at: Date | null };
const clientRow = (clientId: string) =>
  withTestSql(async (sql) => {
    const [row] = await sql<ClientRow[]>`
      select kind, name, redirect_uris, metadata_expires_at from oauth_clients where client_id = ${clientId}`;
    return row;
  });

const authorizeAs = (clientId: string, redirectUri: string, o: Params = {}) =>
  authorize(authorizeParams(clientId, redirectUri, pkce().challenge, o));

const isConsent = (res: Response) =>
  res.status === 302 && new URL(res.headers.get('location') ?? 'x:', 'https://x').pathname === '/oauth/consent';

describe('R12 CIMD clients connect', () => {
  test.each([
    ['127.0.0.1', 'http://127.0.0.1:49152/callback'],
    ['localhost', 'http://localhost:61000/callback'],
  ])(
    'R12 R20 Claude Code’s document, loopback %s on a random port: one fetch with Accept application/json → consent → tokens → MCP',
    async (_h, redirect) => {
      const path = fresh('claude-code');
      const id = urlOf(path);
      serve(path, claudeCode(id));
      const { tokens } = await connect(userId, id, redirect);
      const agent = await tokenAgent(userId, tokens.access_token);
      await agent.ok('search_items', {});
      await agent.close();
      expect({
        fetches: fetchesOf(path).map((r) => r.method),
        accept: net.accepts.filter((r) => r.path === path).map((r) => r.accept),
        row: await clientRow(id),
        clientName: (await grantOf(tokens.access_token)).client_name,
      }).toEqual({
        fetches: ['GET'],
        accept: ['application/json'],
        row: expect.objectContaining({
          kind: 'cimd',
          name: 'Claude Code',
          redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback'],
        }),
        clientName: 'Claude Code',
      });
    }
  );

  test('R12 ChatGPT’s document (private_key_jwt declared, none supported) → tokens as a public client → MCP; the logo is never fetched', async () => {
    const path = fresh('chatgpt');
    const id = urlOf(path);
    serve(path, chatgpt(id));
    const { tokens } = await connect(userId, id, CHATGPT_REDIRECT);
    const agent = await tokenAgent(userId, tokens.access_token);
    await agent.ok('inventory_summary', {});
    await agent.close();
    expect({
      paths: net.requests.map((r) => r.path),
      kind: (await clientRow(id)).kind,
      clientName: (await grantOf(tokens.access_token)).client_name,
    }).toEqual({ paths: [path], kind: 'cimd', clientName: 'ChatGPT' });
  });

  test('R12 R21 client_name is cleaned and capped at 100; absent, it is the client ID’s host', async () => {
    const long = fresh('long');
    serve(long, { ...claudeCode(urlOf(long)), client_name: `‮${'L'.repeat(150)}` });
    const unnamed = fresh('unnamed');
    serve(unnamed, omit(claudeCode(urlOf(unnamed)), 'client_name'));
    expect(isConsent(await authorizeAs(urlOf(long), 'http://127.0.0.1/callback'))).toBe(true);
    expect(isConsent(await authorizeAs(urlOf(unnamed), 'http://127.0.0.1/callback'))).toBe(true);
    expect({
      long: (await clientRow(urlOf(long))).name,
      unnamed: (await clientRow(urlOf(unnamed))).name,
    }).toEqual({ long: 'L'.repeat(100), unnamed: 'files.example' });
  });

  test('R12 a document of exactly 5120 bytes is accepted', async () => {
    const path = fresh('exact');
    const base = JSON.stringify({ ...claudeCode(urlOf(path)), pad: '' });
    const doc = { ...claudeCode(urlOf(path)), pad: 'p'.repeat(5120 - Buffer.byteLength(base)) };
    expect(Buffer.byteLength(JSON.stringify(doc))).toBe(5120);
    serve(path, doc);
    expect(isConsent(await authorizeAs(urlOf(path), 'http://127.0.0.1/callback'))).toBe(true);
  });
});

describe('R12 R20 CIMD refusals → 400 page, no redirect, nothing stored', () => {
  type Refusal = [label: string, setup: () => { id: string; redirect: string }, reachesNetwork: boolean];
  const doc = (mutate: (d: Record<string, unknown>, id: string) => unknown, opts: { headers?: Record<string, string>; status?: number } = {}) =>
    () => {
      const path = fresh('bad');
      const id = urlOf(path);
      serve(path, mutate(claudeCode(id), id), opts.headers, opts.status);
      return { id, redirect: 'http://127.0.0.1/callback' };
    };
  const fixed = (path: string) => () => ({ id: urlOf(path), redirect: 'http://127.0.0.1/callback' });
  const REFUSALS: Refusal[] = [
    ['client_id differs from the URL', doc((d) => ({ ...d, client_id: 'https://files.example/someone-else' })), true],
    ['client_id differs only by a trailing slash', doc((d, id) => ({ ...d, client_id: `${id}/` })), true],
    ['the server redirects (/to-cdn)', fixed('/to-cdn'), true],
    ['5121 bytes', doc((d) => {
      const base = JSON.stringify({ ...d, pad: '' });
      return { ...d, pad: 'p'.repeat(5121 - Buffer.byteLength(base)) };
    }), true],
    ['status 404', doc((d) => d, { status: 404 }), true],
    ['status 500', doc((d) => d, { status: 500 }), true],
    ['status 203', doc((d) => d, { status: 203 }), true],
    ['a body that is not JSON', doc(() => 'not json'), true],
    ['a JSON array', doc(() => '[]'), true],
    ['redirect_uris missing', doc((d) => omit(d, 'redirect_uris')), true],
    ['redirect_uris with a non-loopback http URI', doc((d) => ({ ...d, redirect_uris: ['http://evil.example/cb'] })), true],
    ['client_secret present', doc((d) => ({ ...d, client_secret: 'shh' })), true],
    ['client_secret_expires_at present', doc((d) => ({ ...d, client_secret_expires_at: 0 })), true],
    ['grant_types without authorization_code', doc((d) => ({ ...d, grant_types: ['refresh_token'] })), true],
    ['private_key_jwt only (method)', doc((d) => ({ ...d, token_endpoint_auth_method: 'private_key_jwt' })), true],
    ['private_key_jwt only (methods supported, method none)', doc((d) => ({ ...d, token_endpoint_auth_methods_supported: ['private_key_jwt'] })), true],
    ['a host resolving to a private address', () => {
      net.dns['private.example'] = ['192.168.0.5'];
      return { id: 'https://private.example/oauth/c.json', redirect: 'http://127.0.0.1/callback' };
    }, false],
    ['an unresolvable host', () => ({ id: 'https://nowhere.example/c.json', redirect: 'http://127.0.0.1/callback' }), false],
    ['userinfo in the URL', () => ({ id: 'https://user:pw@files.example/oauth/c.json', redirect: 'http://127.0.0.1/callback' }), false],
    ['a fragment in the URL', () => ({ id: 'https://files.example/oauth/c.json#f', redirect: 'http://127.0.0.1/callback' }), false],
    ['a .. segment in the URL', () => ({ id: 'https://files.example/oauth/../c.json', redirect: 'http://127.0.0.1/callback' }), false],
    ['a . segment in the URL', () => ({ id: 'https://files.example/oauth/./c.json', redirect: 'http://127.0.0.1/callback' }), false],
    ['the root path', () => ({ id: 'https://files.example/', redirect: 'http://127.0.0.1/callback' }), false],
    ['no real path, only a query (https://host?/doc)', () => ({ id: 'https://files.example?/doc', redirect: 'http://127.0.0.1/callback' }), false],
  ];

  test.each(REFUSALS)('R12 %s', async (label, setup, reachesNetwork) => {
    const { id, redirect } = setup();
    const res = await authorizeAs(id, redirect);
    expect({
      label,
      status: res.status,
      location: res.headers.get('location'),
      html: (res.headers.get('content-type') ?? '').startsWith('text/html'),
      network: net.requests.length > 0,
    }).toEqual({ label, status: 400, location: null, html: true, network: reachesNetwork });
    expect(await clientRow(id)).toBeUndefined();
  });

  test('R12 a redirect_uri the document does not list → 400 page, no redirect', async () => {
    const path = fresh('unlisted');
    serve(path, claudeCode(urlOf(path)));
    const res = await authorizeAs(urlOf(path), 'http://127.0.0.1/elsewhere');
    expect({ status: res.status, location: res.headers.get('location') }).toEqual({ status: 400, location: null });
  });

  test('R20 a document that never answers is refused within the 5 s CIMD timeout', async () => {
    const started = performance.now();
    const res = await authorizeAs(urlOf('/hang'), 'http://127.0.0.1/callback');
    const elapsed = performance.now() - started;
    expect({ status: res.status, location: res.headers.get('location') }).toEqual({ status: 400, location: null });
    expect(elapsed).toBeGreaterThanOrEqual(4_500);
    expect(elapsed).toBeLessThan(8_000);
  }, 20_000);

  test('R12 an invalid document is not stored: once fixed, the next authorization fetches again and succeeds', async () => {
    const path = fresh('fixed-later');
    const id = urlOf(path);
    serve(path, { ...claudeCode(id), client_secret: 'shh' });
    expect((await authorizeAs(id, 'http://127.0.0.1/callback')).status).toBe(400);
    serve(path, claudeCode(id));
    expect(isConsent(await authorizeAs(id, 'http://127.0.0.1/callback'))).toBe(true);
    expect(fetchesOf(path)).toHaveLength(2);
  });
});

describe('R12 CIMD cache', () => {
  const CLAMP: Array<[label: string, headers: Record<string, string | null>, seconds: number]> = [
    ['max-age=3600', { 'cache-control': 'max-age=3600' }, 3600],
    ['max-age=10 → 300', { 'cache-control': 'max-age=10' }, 300],
    ['max-age=1000000 → 86400', { 'cache-control': 'max-age=1000000' }, 86_400],
    ['no Cache-Control → 300', { 'cache-control': null }, 300],
    ['no-store → now', { 'cache-control': 'no-store' }, 0],
  ];
  test.each(CLAMP)('R12 %s: metadata_expires_at = now + the clamped max-age', async (label, headers, seconds) => {
    const path = fresh('clamp');
    const id = urlOf(path);
    serve(path, claudeCode(id), headers);
    const before = Date.now();
    expect(isConsent(await authorizeAs(id, 'http://127.0.0.1/callback'))).toBe(true);
    const after = Date.now();
    const expires = (await clientRow(id)).metadata_expires_at?.getTime() ?? NaN;
    expect({ label, within: expires >= before + seconds * 1000 && expires <= after + seconds * 1000 }).toEqual({
      label,
      within: true,
    });
  });

  test('R12 within max-age a second authorization makes no request', async () => {
    const path = fresh('cached');
    const id = urlOf(path);
    serve(path, claudeCode(id), { 'cache-control': 'max-age=600' });
    expect(isConsent(await authorizeAs(id, 'http://127.0.0.1/callback'))).toBe(true);
    expect(isConsent(await authorizeAs(id, 'http://127.0.0.1/callback'))).toBe(true);
    expect(fetchesOf(path)).toHaveLength(1);
  });

  test.each([
    ['metadata_expires_at passed (row edit)', { 'cache-control': 'max-age=600' }, true],
    ['the document was no-store', { 'cache-control': 'no-store' }, false],
  ])('R12 %s → the next authorization refetches and stores the new document', async (_l, headers, edit) => {
    const path = fresh('refetch');
    const id = urlOf(path);
    serve(path, claudeCode(id), headers);
    expect(isConsent(await authorizeAs(id, 'http://127.0.0.1/callback'))).toBe(true);
    if (edit) {
      await withTestSql(
        (sql) => sql`update oauth_clients set metadata_expires_at = now() - interval '1 second' where client_id = ${id}`
      );
    }
    serve(path, { ...claudeCode(id), client_name: 'Claude Code v2' }, headers);
    expect(isConsent(await authorizeAs(id, 'http://127.0.0.1/callback'))).toBe(true);
    expect({ fetches: fetchesOf(path).length, name: (await clientRow(id)).name }).toEqual({
      fetches: 2,
      name: 'Claude Code v2',
    });
  });

  test('R12 an expired document that now fails is refused: the stale row is not used', async () => {
    const path = fresh('gone');
    const id = urlOf(path);
    serve(path, claudeCode(id), { 'cache-control': 'max-age=600' });
    expect(isConsent(await authorizeAs(id, 'http://127.0.0.1/callback'))).toBe(true);
    await withTestSql(
      (sql) => sql`update oauth_clients set metadata_expires_at = now() - interval '1 second' where client_id = ${id}`
    );
    net.unserveAll();
    const res = await authorizeAs(id, 'http://127.0.0.1/callback');
    expect({ status: res.status, location: res.headers.get('location') }).toEqual({ status: 400, location: null });
  });

  test('R12 token exchange and refresh succeed with the network gone and the metadata expired: the token endpoint never fetches', async () => {
    const path = fresh('offline');
    const id = urlOf(path);
    serve(path, claudeCode(id));
    const { verifier, challenge } = pkce();
    const auth = await authorize(authorizeParams(id, 'http://127.0.0.1:50000/callback', challenge));
    const loc = new URL((await decide(userId, pendingOf(auth))).headers.get('location') ?? 'x:');

    net.unserveAll();
    net.dns = {};
    net.requests.length = 0;
    await withTestSql(
      (sql) => sql`update oauth_clients set metadata_expires_at = now() - interval '1 second' where client_id = ${id}`
    );
    const exchanged = await tokenCall({
      grant_type: 'authorization_code',
      client_id: id,
      code: loc.searchParams.get('code') ?? '',
      code_verifier: verifier,
      redirect_uri: 'http://127.0.0.1:50000/callback',
    });
    const t = await json(exchanged);
    const refreshed = await refreshCall(id, String(t.refresh_token));
    expect({ exchange: exchanged.status, refresh: refreshed.status, requests: net.requests.length }).toEqual({
      exchange: 200,
      refresh: 200,
      requests: 0,
    });
  });
});

test('R23 the CIMD flow stores the code only as its SHA-256 hex', async () => {
  const path = fresh('hash');
  const id = urlOf(path);
  serve(path, claudeCode(id));
  const { code } = await connect(userId, id, 'http://127.0.0.1/callback');
  const rows = await withTestSql((sql) => sql`select code_hash from oauth_codes where code_hash = ${sha256hex(code)} or code_hash = ${code}`);
  expect(rows.map((r) => r.code_hash)).toEqual([sha256hex(code)]);
});

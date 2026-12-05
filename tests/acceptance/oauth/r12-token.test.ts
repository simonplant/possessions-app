import { Session, baseUrl } from '../../support/client';
import { challenge } from '../../support/mcp';
import { withTestSql } from '../../support/sql';
import {
  LOOPBACK_REDIRECT,
  RFC7636,
  approve,
  authorizeParams,
  callback,
  consentPage,
  exchange,
  fetchAs,
  formBody,
  freshIp,
  mcpWith,
  parseForm,
  postDecision,
  refresh,
  registerClient,
  resource,
  sha256hex,
  startAuthorization,
  tokenRequest,
  type Approved,
  type Registered,
  type Tokens,
} from '../../support/oauth';

// R12 token endpoint (plan-w4.md, Interface → Token; Tests → PKCE, resource, token): form-urlencoded
// only; RFC 6749 errors as JSON `{ error, error_description }` with no-store; reuse of a code revokes
// the grant.

let browser: Session;
let client: Registered;
let other: Registered;
const ip = freshIp();

beforeAll(async () => {
  browser = await Session.newUser();
  client = await registerClient(ip);
  other = await registerClient(ip);
});

const fresh = () => approve(browser, client);
const errorOf = (r: { status: number; body: Record<string, unknown> }) => ({
  status: r.status,
  error: r.body.error,
});

describe('R12 code exchange', () => {
  test('R12 success: 200 oat_/ort_ pair, Bearer, 3600 s, no-store, CORS *', async () => {
    const a = await fresh();
    const r = await exchange(ip, client.client_id, a);
    const t = r.body as unknown as Tokens;
    expect({
      status: r.status,
      access: /^oat_[A-Za-z0-9_-]{43}$/.test(t.access_token),
      refresh: /^ort_[A-Za-z0-9_-]{43}$/.test(t.refresh_token),
      type: t.token_type,
      expiresIn: t.expires_in,
      cache: r.headers.get('cache-control'),
      cors: r.headers.get('access-control-allow-origin'),
    }).toEqual({
      status: 200,
      access: true,
      refresh: true,
      type: 'Bearer',
      expiresIn: 3600,
      cache: 'no-store',
      cors: '*',
    });
  });

  test('R12 the RFC 7636 Appendix B vector exchanges successfully', async () => {
    const pending = await startAuthorization(
      browser,
      authorizeParams(client, RFC7636.challenge)
    );
    const page = await consentPage(browser, pending);
    const res = await postDecision(browser, formBody(parseForm(page.html), 'approve'));
    const code = callback(res).query.get('code') ?? '';
    const r = await tokenRequest(ip, {
      grant_type: 'authorization_code',
      client_id: client.client_id,
      code,
      code_verifier: RFC7636.verifier,
      redirect_uri: LOOPBACK_REDIRECT,
    });
    expect(r.status).toBe(200);
  });

  test('R12 redirect_uri and resource are optional on the exchange', async () => {
    const a = await fresh();
    const r = await tokenRequest(ip, {
      grant_type: 'authorization_code',
      client_id: client.client_id,
      code: a.code,
      code_verifier: a.verifier,
    });
    expect(r.status).toBe(200);
  });

  type Bad = [label: string, params: (a: Approved) => Record<string, string>, status: number, error: string];
  const BAD: Bad[] = [
    ['wrong code_verifier', (a) => ({ code_verifier: `${a.verifier.slice(0, -1)}${a.verifier.endsWith('A') ? 'B' : 'A'}` }), 400, 'invalid_grant'],
    ['the RFC 7636 verifier for another challenge', () => ({ code_verifier: RFC7636.verifier }), 400, 'invalid_grant'],
    ['unknown code', () => ({ code: `oac_${'x'.repeat(43)}` }), 400, 'invalid_grant'],
    ['another client’s client_id', () => ({ client_id: other.client_id }), 400, 'invalid_grant'],
    ['a different redirect_uri', () => ({ redirect_uri: 'http://127.0.0.1:53123/other' }), 400, 'invalid_grant'],
    ['another resource', () => ({ resource: 'https://other.example/api/mcp' }), 400, 'invalid_target'],
    ['unknown client_id', () => ({ client_id: `dcr_${'z'.repeat(22)}` }), 401, 'invalid_client'],
  ];
  test.each(BAD)('R12 %s → %i %s; error_description echoes no secret; no-store', async (label, params, status, error) => {
    const a = await fresh();
    const r = await exchange(ip, client.client_id, a, params(a));
    const text = JSON.stringify(r.body);
    expect({
      label,
      ...errorOf(r),
      description: typeof r.body.error_description,
      echoes: text.includes(a.code) || text.includes(a.verifier),
      cache: r.headers.get('cache-control'),
    }).toEqual({ label, status, error, description: 'string', echoes: false, cache: 'no-store' });
  });

  test('R12 an expired code (row edit) → invalid_grant', async () => {
    const a = await fresh();
    await withTestSql(
      (sql) => sql`update oauth_codes set expires_at = now() - interval '1 second'
                   where code_hash = ${sha256hex(a.code)}`
    );
    expect(errorOf(await exchange(ip, client.client_id, a))).toEqual({ status: 400, error: 'invalid_grant' });
  });

  test('R12 code reuse → invalid_grant and the first exchange’s tokens stop working', async () => {
    const a = await fresh();
    const first = await exchange(ip, client.client_id, a);
    expect(first.status).toBe(200);
    const t = first.body as unknown as Tokens;
    expect((await mcpWith(t.access_token)).status).toBe(200);

    expect(errorOf(await exchange(ip, client.client_id, a))).toEqual({ status: 400, error: 'invalid_grant' });
    const mcp = await mcpWith(t.access_token);
    expect({ status: mcp.status, challenge: mcp.headers.get('www-authenticate') }).toEqual({
      status: 401,
      challenge: challenge(),
    });
    expect(errorOf(await refresh(ip, client.client_id, t.refresh_token))).toEqual({
      status: 400,
      error: 'invalid_grant',
    });
  });
});

describe('R12 refresh', () => {
  const connect = async () => {
    const a = await fresh();
    return (await exchange(ip, client.client_id, a)).body as unknown as Tokens;
  };

  test('R12 refresh with the canonical resource (trailing slash) → 200; with another resource → invalid_target', async () => {
    const t = await connect();
    const bad = await tokenRequest(ip, {
      grant_type: 'refresh_token',
      client_id: client.client_id,
      refresh_token: t.refresh_token,
      resource: 'https://other.example/api/mcp',
    });
    expect(errorOf(bad)).toEqual({ status: 400, error: 'invalid_target' });
    const ok = await tokenRequest(ip, {
      grant_type: 'refresh_token',
      client_id: client.client_id,
      refresh_token: t.refresh_token,
      resource: `${resource()}/`,
    });
    expect(ok.status).toBe(200);
  });

  test('R12 a narrower scope on refresh is ignored: the new tokens carry the grant’s scopes', async () => {
    const t = await connect();
    const r = await tokenRequest(ip, {
      grant_type: 'refresh_token',
      client_id: client.client_id,
      refresh_token: t.refresh_token,
      scope: 'inventory:read',
    });
    expect({ status: r.status, scope: String(r.body.scope).split(' ').sort() }).toEqual({
      status: 200,
      scope: ['inventory:read', 'inventory:write'],
    });
  });

  test('R12 another client’s refresh → invalid_grant; the token still works for its own client', async () => {
    const t = await connect();
    expect(errorOf(await refresh(ip, other.client_id, t.refresh_token))).toEqual({
      status: 400,
      error: 'invalid_grant',
    });
    expect((await refresh(ip, client.client_id, t.refresh_token)).status).toBe(200);
  });

  test('R12 an expired refresh token (row edit) → invalid_grant', async () => {
    const t = await connect();
    await withTestSql(
      (sql) => sql`update oauth_refresh_tokens set expires_at = now() - interval '1 second'
                   where token_hash = ${sha256hex(t.refresh_token)}`
    );
    expect(errorOf(await refresh(ip, client.client_id, t.refresh_token))).toEqual({
      status: 400,
      error: 'invalid_grant',
    });
  });
});

describe('R12 request format', () => {
  test('R12 a JSON body → invalid_request', async () => {
    const a = await fresh();
    const res = await fetchAs(ip)(`${baseUrl()}/api/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: client.client_id,
        code: a.code,
        code_verifier: a.verifier,
      }),
    });
    expect({ status: res.status, error: ((await res.json()) as { error?: string }).error }).toEqual({
      status: 400,
      error: 'invalid_request',
    });
  });

  test('R12 a repeated parameter → invalid_request', async () => {
    const a = await fresh();
    const r = await tokenRequest(ip, [
      ['grant_type', 'authorization_code'],
      ['client_id', client.client_id],
      ['code', a.code],
      ['code', a.code],
      ['code_verifier', a.verifier],
    ]);
    expect(errorOf(r)).toEqual({ status: 400, error: 'invalid_request' });
  });

  test.each(['password', 'client_credentials', 'urn:ietf:params:oauth:grant-type:device_code'])(
    'R12 grant_type=%s → unsupported_grant_type',
    async (grantType) => {
      const r = await tokenRequest(ip, { grant_type: grantType, client_id: client.client_id });
      expect(errorOf(r)).toEqual({ status: 400, error: 'unsupported_grant_type' });
    }
  );

  test('R12 OPTIONS → 204 with CORS *', async () => {
    const res = await fetchAs(ip)(`${baseUrl()}/api/oauth/token`, {
      method: 'OPTIONS',
      headers: { origin: 'https://claude.ai', 'access-control-request-method': 'POST' },
    });
    expect({ status: res.status, cors: res.headers.get('access-control-allow-origin') }).toEqual({
      status: 204,
      cors: '*',
    });
  });
});

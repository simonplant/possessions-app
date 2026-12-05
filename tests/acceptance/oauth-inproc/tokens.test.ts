import { challenge, rawPost } from '../../support/inproc-mcp';
import type { ChangeOut } from '../../support/mcp';
import { withTestSql } from '../../support/sql';
import { createTestUser } from '../../support/users';
import {
  APP,
  RESOURCE,
  authorize,
  authorizeParams,
  bootOAuth,
  connect,
  decide,
  grantIdOfCode,
  grantOf,
  json,
  revokedReason,
  pendingOf,
  pkce,
  refreshCall,
  registerDcr,
  sha256hex,
  tokenAgent,
  tokenCall,
  type Params,
} from '../../support/oauth-inproc';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// R12 tokens and R1 principal in process (plan-w4.md, Interface → Token, Principal, Lifetimes; Tests →
// R12 token, R12 resource, R1): lifetimes from now() (the system clock: no suite sets CLOCK_START);
// concurrent exchanges and refreshes have one winner and revoke the grant; tokens are bound to the
// canonical resource; the principal is `grant:<id>` with the grant's client name and scopes.

const LOOPBACK = 'http://127.0.0.1/callback';
let userId: string;
let client: { client_id: string; client_name: string };

beforeAll(async () => {
  await bootOAuth();
  userId = (await createTestUser()).userId;
  client = await registerDcr({ client_name: 'Inproc agent', redirect_uris: [LOOPBACK, 'http://localhost/callback'] });
});

const mcp401 = async (token: string) => {
  const res = await rawPost({ authorization: `Bearer ${token}` });
  return { status: res.status, challenge: res.headers.get('www-authenticate') };
};
const UNAUTHORIZED = () => ({ status: 401, challenge: challenge() });

/** Authorize and approve; returns the code without exchanging it. */
async function approved(o: Params = {}) {
  const { verifier, challenge: c } = pkce();
  const params = authorizeParams(client.client_id, LOOPBACK, c, o);
  const auth = await authorize(params);
  const pending = pendingOf(auth);
  const decision = await decide(userId, pending);
  const code = new URL(decision.headers.get('location') ?? 'x:').searchParams.get('code') ?? '';
  return { code, verifier, pending, auth, decision };
}
const exchangeCode = (code: string, verifier: string, extra: Record<string, string> = {}) =>
  tokenCall({ grant_type: 'authorization_code', client_id: client.client_id, code, code_verifier: verifier, redirect_uri: LOOPBACK, ...extra });

const within = (t: Date | undefined, from: number, to: number, seconds: number) =>
  t !== undefined && t.getTime() >= from + seconds * 1000 && t.getTime() <= to + seconds * 1000;

describe('R12 lifetimes (now() from src/lib/clock.ts)', () => {
  test('R12 request 10 min, code 5 min, access 1 h (expires_in 3600), refresh 30 days', async () => {
    const t0 = Date.now();
    const { code, verifier, pending } = await approved();
    const t1 = Date.now();
    const res = await exchangeCode(code, verifier);
    const t2 = Date.now();
    const body = await json(res);
    const rows = await withTestSql(async (sql) => {
      const [request] = await sql<{ expires_at: Date }[]>`
        select expires_at from oauth_authorization_requests where handle_hash = ${sha256hex(pending.handle)}`;
      const [codeRow] = await sql<{ expires_at: Date }[]>`
        select expires_at from oauth_codes where code_hash = ${sha256hex(code)}`;
      const [access] = await sql<{ expires_at: Date }[]>`
        select expires_at from oauth_access_tokens where token_hash = ${sha256hex(String(body.access_token))}`;
      const [refresh] = await sql<{ expires_at: Date }[]>`
        select expires_at from oauth_refresh_tokens where token_hash = ${sha256hex(String(body.refresh_token))}`;
      return { request, codeRow, access, refresh };
    });
    expect({
      status: res.status,
      expiresIn: body.expires_in,
      request: within(rows.request?.expires_at, t0, t1, 600),
      code: within(rows.codeRow?.expires_at, t0, t1, 300),
      access: within(rows.access?.expires_at, t1, t2, 3600),
      refresh: within(rows.refresh?.expires_at, t1, t2, 30 * 86_400),
    }).toEqual({ status: 200, expiresIn: 3600, request: true, code: true, access: true, refresh: true });
  });

  test('R12 an expired authorization request (row edit) cannot be approved', async () => {
    const { challenge: c } = pkce();
    const pending = pendingOf(await authorize(authorizeParams(client.client_id, LOOPBACK, c)));
    await withTestSql(
      (sql) => sql`update oauth_authorization_requests set expires_at = now() - interval '1 second'
                   where handle_hash = ${sha256hex(pending.handle)}`
    );
    const res = await decide(userId, pending);
    expect({ status: res.status, location: res.headers.get('location') }).toEqual({ status: 400, location: null });
  });

  test('R1 an access token past expires_at (row edit) → 401; its refresh token still rotates', async () => {
    const { tokens } = await connect(userId, client.client_id, LOOPBACK);
    await withTestSql(
      (sql) => sql`update oauth_access_tokens set expires_at = now() - interval '1 second'
                   where token_hash = ${sha256hex(tokens.access_token)}`
    );
    expect(await mcp401(tokens.access_token)).toEqual(UNAUTHORIZED());
    expect((await refreshCall(client.client_id, tokens.refresh_token)).status).toBe(200);
  });
});

describe('R12 concurrency: exactly one winner, the loser is reuse and revokes the grant', () => {
  test('R12 two concurrent exchanges of one code', async () => {
    const { code, verifier } = await approved();
    const grantId = await grantIdOfCode(code);
    const results = await Promise.all([exchangeCode(code, verifier), exchangeCode(code, verifier)]);
    const bodies = await Promise.all(results.map(json));
    const winner = bodies.find((b) => typeof b.access_token === 'string');
    expect({
      statuses: results.map((r) => r.status).sort(),
      loser: bodies.find((b) => b.error)?.error,
    }).toEqual({ statuses: [200, 400], loser: 'invalid_grant' });
    expect(await revokedReason(String(grantId))).toBe('code_reuse');
    expect(await mcp401(String(winner?.access_token))).toEqual(UNAUTHORIZED());
  });

  test('R12 two concurrent refreshes of one token', async () => {
    const { tokens } = await connect(userId, client.client_id, LOOPBACK);
    const grant = await grantOf(tokens.access_token);
    const results = await Promise.all([
      refreshCall(client.client_id, tokens.refresh_token),
      refreshCall(client.client_id, tokens.refresh_token),
    ]);
    const bodies = await Promise.all(results.map(json));
    const winner = bodies.find((b) => typeof b.access_token === 'string');
    expect({
      statuses: results.map((r) => r.status).sort(),
      loser: bodies.find((b) => b.error)?.error,
    }).toEqual({ statuses: [200, 400], loser: 'invalid_grant' });
    expect(await revokedReason(grant.id)).toBe('refresh_reuse');
    expect(await mcp401(String(winner?.access_token))).toEqual(UNAUTHORIZED());
    expect(await mcp401(tokens.access_token)).toEqual(UNAUTHORIZED());
  });
});

describe('R12 resource binding', () => {
  const ACCEPTED: Array<[string, string]> = [
    ['canonical', RESOURCE],
    ['one trailing slash', `${RESOURCE}/`],
    ['uppercase host', RESOURCE.replace('inventory.inproc.example', 'INVENTORY.inproc.example')],
    ['uppercase scheme', RESOURCE.replace('https', 'HTTPS')],
    ['the default port', RESOURCE.replace('example/', 'example:443/')],
  ];
  test.each(ACCEPTED)('R12 resource %s at authorize → consent; the grant binds the canonical resource', async (label, resource) => {
    const { tokens } = await connect(userId, client.client_id, LOOPBACK, { resource });
    const grant = await withTestSql(async (sql) => {
      const [row] = await sql<{ resource: string }[]>`
        select g.resource from oauth_grants g join oauth_access_tokens t on t.grant_id = g.id
        where t.token_hash = ${sha256hex(tokens.access_token)}`;
      return row;
    });
    expect({ label, resource: grant?.resource, mcp: (await rawPost({ authorization: `Bearer ${tokens.access_token}` })).status }).toEqual({
      label,
      resource: RESOURCE,
      mcp: 200,
    });
  });

  const REFUSED: Array<[string, string]> = [
    ['two trailing slashes', `${RESOURCE}//`],
    ['http', RESOURCE.replace('https', 'http')],
    ['another port', RESOURCE.replace('example/', 'example:8443/')],
    ['a path in another case', RESOURCE.replace('/api/mcp', '/API/MCP')],
    ['the issuer, not the resource', APP],
  ];
  test.each(REFUSED)('R12 resource %s at authorize → redirect invalid_target with iss', async (label, resource) => {
    const { challenge: c } = pkce();
    const res = await authorize(authorizeParams(client.client_id, LOOPBACK, c, { resource }));
    const q = new URL(res.headers.get('location') ?? 'x:').searchParams;
    expect({ label, status: res.status, error: q.get('error'), iss: q.get('iss') }).toEqual({
      label,
      status: 302,
      error: 'invalid_target',
      iss: APP,
    });
  });

  test('R1 R12 grant.resource edited to another URL → MCP 401 with the W3 challenge', async () => {
    const { tokens } = await connect(userId, client.client_id, LOOPBACK);
    const grant = await grantOf(tokens.access_token);
    await withTestSql((sql) => sql`update oauth_grants set resource = 'https://elsewhere.example/api/mcp' where id = ${grant.id}`);
    expect(await mcp401(tokens.access_token)).toEqual(UNAUTHORIZED());
  });

  test('R12 another resource at the token and refresh requests → invalid_target', async () => {
    const { code, verifier } = await approved();
    const ex = await exchangeCode(code, verifier, { resource: 'https://elsewhere.example/api/mcp' });
    const { tokens } = await connect(userId, client.client_id, LOOPBACK);
    const rf = await tokenCall({
      grant_type: 'refresh_token',
      client_id: client.client_id,
      refresh_token: tokens.refresh_token,
      resource: 'https://elsewhere.example/api/mcp',
    });
    expect({ exchange: (await json(ex)).error, refresh: (await json(rf)).error }).toEqual({
      exchange: 'invalid_target',
      refresh: 'invalid_target',
    });
  });
});

describe('R12 loopback redirects match on any port', () => {
  test.each([
    ['127.0.0.1 on port 1', 'http://127.0.0.1:1/callback', true],
    ['127.0.0.1 on port 65535', 'http://127.0.0.1:65535/callback', true],
    ['localhost on port 8080', 'http://localhost:8080/callback', true],
    ['127.0.0.1, other path', 'http://127.0.0.1:8080/other', false],
    ['[::1] (not registered)', 'http://[::1]:8080/callback', false],
  ])('R12 %s', async (label, redirect, matches) => {
    const res = await authorize(authorizeParams(client.client_id, redirect, pkce().challenge));
    const loc = res.headers.get('location');
    expect({ label, status: res.status, consent: loc !== null && new URL(loc, APP).pathname === '/oauth/consent' }).toEqual({
      label,
      status: matches ? 302 : 400,
      consent: matches,
    });
  });

  test('R12 the code is bound to the port-bearing redirect URI it was issued for', async () => {
    const { verifier, challenge: c } = pkce();
    const redirect = 'http://127.0.0.1:43210/callback';
    const pending = pendingOf(await authorize(authorizeParams(client.client_id, redirect, c)));
    const decision = await decide(userId, pending);
    const loc = new URL(decision.headers.get('location') ?? 'x:');
    const code = loc.searchParams.get('code') ?? '';
    const other = await tokenCall({ grant_type: 'authorization_code', client_id: client.client_id, code, code_verifier: verifier, redirect_uri: LOOPBACK });
    expect({ target: `${loc.origin}${loc.pathname}`, error: (await json(other)).error }).toEqual({
      target: redirect,
      error: 'invalid_grant',
    });
  });
});

describe('R1 R3 the OAuth principal', () => {
  test('R1 R3 principalId grant:<id>, clientName the registered name, scopes from the grant; stable across rotation', async () => {
    const { tokens } = await connect(userId, client.client_id, LOOPBACK);
    const grant = await grantOf(tokens.access_token);
    // The approval ticked no write box, so the grant holds read only; writing needs write on the grant.
    expect(grant.scopes).toEqual(['inventory:read']);
    const reader = await tokenAgent(userId, tokens.access_token);
    expect((await reader.err('add_items', { items: [{ name: 'No' }] })).code).toBe('FORBIDDEN');
    await reader.close();

    await withTestSql(
      (sql) => sql`update oauth_grants set scopes = array['inventory:read', 'inventory:write'] where id = ${grant.id}`
    );
    const writer = await tokenAgent(userId, tokens.access_token);
    const first = await writer.ok<{ items: Array<{ id: string }> }>('add_items', { items: [{ name: 'By grant' }] });
    await writer.close();

    const rotated = await json(await refreshCall(client.client_id, tokens.refresh_token));
    const again = await tokenAgent(userId, String(rotated.access_token));
    await again.ok('update_item', { itemId: first.items[0].id, name: 'By grant, rotated' });
    const { changes } = await again.ok<{ changes: ChangeOut[] }>('get_history', { itemId: first.items[0].id });
    await again.close();
    expect(changes.map((c) => ({ actorType: c.actorType, principalId: c.principalId, clientName: c.clientName }))).toEqual([
      { actorType: 'agent', principalId: `grant:${grant.id}`, clientName: 'Inproc agent' },
      { actorType: 'agent', principalId: `grant:${grant.id}`, clientName: 'Inproc agent' },
    ]);
  });

  test('R1 the token of another user’s grant reads only that user’s inventory', async () => {
    const other = (await createTestUser()).userId;
    const { tokens } = await connect(other, client.client_id, LOOPBACK);
    const agent = await tokenAgent(other, tokens.access_token);
    const summary = await agent.ok<{ itemCount?: number }>('inventory_summary', {});
    await agent.close();
    expect({ grantUser: await withTestSql(async (sql) => (await sql`select user_id from oauth_grants where id = ${(await grantOf(tokens.access_token)).id}`)[0].user_id), items: summary.itemCount }).toEqual({
      grantUser: other,
      items: 0,
    });
  });
});

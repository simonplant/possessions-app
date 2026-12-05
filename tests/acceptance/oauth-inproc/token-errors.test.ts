import { createHash, randomBytes } from 'node:crypto';
import { format } from 'node:util';
import { challenge, rawPost } from '../../support/inproc-mcp';
import { withTestSql } from '../../support/sql';
import { createTestUser } from '../../support/users';
import {
  APP,
  authorize,
  authorizeParams,
  bootOAuth,
  call,
  connect,
  decide,
  grantIdOfCode,
  grantOf,
  json,
  pendingOf,
  pkce,
  refreshCall,
  registerDcr,
  revokeCall,
  revokedReason,
  sha256hex,
  tokenCall,
  type Params,
  type RouteName,
} from '../../support/oauth-inproc';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// R12 token, PKCE and revocation errors, CORS preflight, the authorize error page, pruning, and the R23
// log lines, in process (plan-w4.md, Interface → Authorization, Token, Revocation, Logging; Schema →
// pruning): every route is the real handler against possessions_test.

const LOOPBACK = 'http://127.0.0.1/callback';
const LOCALHOST = 'http://localhost/callback';
let userId: string;
let clientA: string;
let clientB: string;

beforeAll(async () => {
  await bootOAuth();
  userId = (await createTestUser()).userId;
  clientA = (await registerDcr({ client_name: 'Errors agent A', redirect_uris: [LOOPBACK, LOCALHOST] })).client_id;
  clientB = (await registerDcr({ client_name: 'Errors agent B', redirect_uris: [LOOPBACK, LOCALHOST] })).client_id;
});

const challengeOf = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');
const b64url = (n: number) => randomBytes(n * 2).toString('base64url').slice(0, n);

const mcpStatus = async (token: string) => {
  const res = await rawPost({ authorization: `Bearer ${token}` });
  return { status: res.status, challenge: res.headers.get('www-authenticate') };
};
const UNAUTHORIZED = () => ({ status: 401, challenge: challenge() });

/** Authorize and approve for `clientId` with `codeChallenge`; the code, unexchanged. */
async function approvedCode(clientId: string, codeChallenge: string, redirect = LOOPBACK) {
  const auth = await authorize(authorizeParams(clientId, redirect, codeChallenge));
  const decision = await decide(userId, pendingOf(auth));
  return new URL(decision.headers.get('location') ?? 'x:').searchParams.get('code') ?? '';
}

const exchange = (code: string, verifier: string, o: Record<string, string> = {}) =>
  tokenCall({ grant_type: 'authorization_code', client_id: clientA, code, code_verifier: verifier, redirect_uri: LOOPBACK, ...o });

/** Every line written to console or stdout/stderr while `run` executes (the in-process server log). */
async function logged<T>(run: () => Promise<T>): Promise<{ result: T; lines: string[] }> {
  const lines: string[] = [];
  const push = (s: unknown) => void lines.push(...String(s).split('\n').filter((l) => l.length > 0));
  const spies: jest.SpyInstance[] = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
    jest.spyOn(console, m).mockImplementation((...a: unknown[]) => push(format(...a)))
  );
  for (const stream of [process.stdout, process.stderr]) {
    spies.push(
      jest.spyOn(stream, 'write').mockImplementation(((chunk: unknown) => {
        push(Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk);
        return true;
      }) as unknown as typeof stream.write)
    );
  }
  try {
    return { result: await run(), lines };
  } finally {
    for (const s of spies) s.mockRestore();
  }
}

/**
 * One token/revoke call's error as seen by a client and by the log: status, RFC 6749 `error`,
 * Cache-Control no-store, a log line naming the outcome (R23), and which `secrets` reached the log.
 * inferred: the token endpoint's line reads `oauth token … outcome=<RFC 6749 error code>` (the format
 * observed in the run log).
 */
async function failure(run: () => Promise<Response>, secrets: string[] = []) {
  const { result: res, lines } = await logged(run);
  const body = await json(res);
  const error = typeof body.error === 'string' ? body.error : '';
  return {
    status: res.status,
    error,
    noStore: (res.headers.get('cache-control') ?? '').includes('no-store'),
    logged: error !== '' && lines.some((l) => l.includes('oauth token') && l.includes(`outcome=${error}`)),
    leaked: secrets.filter((s) => lines.some((l) => l.includes(s))),
    description: typeof body.error_description === 'string' ? body.error_description : '',
  };
}
const refused = (status: number, error: string) => ({ status, error, noStore: true, logged: true, leaked: [] });

describe('R12 PKCE at the token endpoint (verifier 43–128 of [A-Za-z0-9-._~])', () => {
  test.each([
    ['42 characters', b64url(42)],
    ['129 characters', b64url(129)],
    ['43 characters with a +', `${b64url(42)}+`],
  ])('R12 a verifier of %s, with the challenge derived from it → invalid_grant', async (label, verifier) => {
    const code = await approvedCode(clientA, challengeOf(verifier));
    expect({ label, ...(await failure(() => exchange(code, verifier), [code, verifier])) }).toMatchObject({
      label,
      ...refused(400, 'invalid_grant'),
    });
  });

  test.each([
    ['43 characters', b64url(43)],
    ['128 characters including -._~', `-._~${b64url(124)}`],
  ])('R12 a verifier of %s → tokens', async (label, verifier) => {
    const code = await approvedCode(clientA, challengeOf(verifier));
    const res = await exchange(code, verifier);
    expect({ label, status: res.status, token: String((await json(res)).access_token).startsWith('oat_') }).toEqual({
      label,
      status: 200,
      token: true,
    });
  });

  test('R12 a wrong verifier → invalid_grant; the code still exchanges with the right one', async () => {
    const { verifier, challenge: c } = pkce();
    const code = await approvedCode(clientA, c);
    const wrong = await failure(() => exchange(code, pkce().verifier), [code, verifier]);
    const right = await exchange(code, verifier);
    expect({ wrong, right: right.status }).toMatchObject({ wrong: refused(400, 'invalid_grant'), right: 200 });
  });
});

describe('R12 PKCE at authorize (code_challenge is 43 base64url characters)', () => {
  const full = challengeOf(b64url(43));
  test.each([
    ['42 characters', full.slice(0, 42)],
    ['44 characters', `${full}A`],
    ['43 characters ending in =', `${full.slice(0, 42)}=`],
  ])('R12 a challenge of %s → redirect invalid_request with iss', async (label, c) => {
    const res = await authorize(authorizeParams(clientA, LOOPBACK, c));
    const q = new URL(res.headers.get('location') ?? 'x:', APP).searchParams;
    expect({ label, status: res.status, error: q.get('error'), iss: q.get('iss') }).toEqual({
      label,
      status: 302,
      error: 'invalid_request',
      iss: APP,
    });
  });

  test('R12 a challenge of 43 characters → consent', async () => {
    const res = await authorize(authorizeParams(clientA, LOOPBACK, full));
    expect({ status: res.status, path: new URL(res.headers.get('location') ?? 'x:', APP).pathname }).toEqual({
      status: 302,
      path: '/oauth/consent',
    });
  });
});

describe('R12 R23 token endpoint request errors', () => {
  async function validExchange() {
    const { verifier, challenge: c } = pkce();
    const code = await approvedCode(clientA, c);
    return {
      code,
      verifier,
      params: { grant_type: 'authorization_code', client_id: clientA, code, code_verifier: verifier, redirect_uri: LOOPBACK },
    };
  }
  const without = (p: Record<string, string>, key: string) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== key));

  test.each(['grant_type', 'client_id', 'code', 'code_verifier'])(
    'R12 missing %s → 400 invalid_request naming it',
    async (param) => {
      const { code, verifier, params } = await validExchange();
      const f = await failure(() => tokenCall(without(params, param)), [code, verifier]);
      expect({ param, ...f, names: new RegExp(`\\b${param}\\b`).test(f.description) }).toMatchObject({
        param,
        ...refused(400, 'invalid_request'),
        names: true,
      });
    }
  );

  test('R12 grant_type=password → 400 unsupported_grant_type', async () => {
    const f = await failure(() => tokenCall({ grant_type: 'password', client_id: clientA, username: 'u', password: 'p' }), ['p']);
    expect(f).toMatchObject({ status: 400, error: 'unsupported_grant_type', noStore: true, logged: true });
  });

  test('R12 an unknown client_id → 401 invalid_client', async () => {
    const { code, verifier, params } = await validExchange();
    const f = await failure(() => tokenCall({ ...params, client_id: `dcr_${b64url(22)}` }), [code, verifier]);
    expect(f).toMatchObject(refused(401, 'invalid_client'));
  });

  test.each(['grant_type', 'client_id', 'code', 'code_verifier'])(
    'R12 %s repeated → 400 invalid_request',
    async (param) => {
      const { code, verifier, params } = await validExchange();
      const body = new URLSearchParams(params);
      body.append(param, params[param as keyof typeof params]);
      const f = await failure(
        () =>
          call('token', '/api/oauth/token', {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body,
          }),
        [code, verifier]
      );
      expect({ param, ...f }).toMatchObject({ param, ...refused(400, 'invalid_request') });
    }
  );

  test.each(['grant_type', 'client_id', 'code', 'code_verifier', 'redirect_uri'])(
    'R12 R21 NUL in %s → 400 invalid_request',
    async (param) => {
      const { code, verifier, params } = await validExchange();
      const p: Record<string, string> = { ...params };
      p[param] = `${p[param]}\u0000`;
      const f = await failure(() => tokenCall(p), [code, verifier]);
      expect({ param, ...f }).toMatchObject({ param, ...refused(400, 'invalid_request') });
    }
  );
});

describe('R12 authorization code errors → invalid_grant', () => {
  test('R12 an unknown code', async () => {
    const verifier = pkce().verifier;
    const code = `oac_${b64url(43)}`;
    expect(await failure(() => exchange(code, verifier), [code, verifier])).toMatchObject(refused(400, 'invalid_grant'));
  });

  test('R12 a code used twice: invalid_grant, the grant revoked (code_reuse), the first exchange’s tokens dead', async () => {
    const { verifier, challenge: c } = pkce();
    const code = await approvedCode(clientA, c);
    const first = await json(await exchange(code, verifier));
    const again = await failure(() => exchange(code, verifier), [code, verifier]);
    expect({
      again,
      reason: await revokedReason(String(await grantIdOfCode(code))),
      mcp: await mcpStatus(String(first.access_token)),
      refresh: (await json(await refreshCall(clientA, String(first.refresh_token)))).error,
    }).toMatchObject({ again: refused(400, 'invalid_grant'), reason: 'code_reuse', mcp: UNAUTHORIZED(), refresh: 'invalid_grant' });
  });

  test('R12 an expired code (expires_at backdated)', async () => {
    const { verifier, challenge: c } = pkce();
    const code = await approvedCode(clientA, c);
    await withTestSql(
      (sql) => sql`update oauth_codes set expires_at = now() - interval '1 second' where code_hash = ${sha256hex(code)}`
    );
    expect(await failure(() => exchange(code, verifier), [code, verifier])).toMatchObject(refused(400, 'invalid_grant'));
  });

  test('R12 a code exchanged by another client', async () => {
    const { verifier, challenge: c } = pkce();
    const code = await approvedCode(clientA, c);
    expect(await failure(() => exchange(code, verifier, { client_id: clientB }), [code, verifier])).toMatchObject(
      refused(400, 'invalid_grant')
    );
  });

  test('R12 a code exchanged with another registered redirect_uri', async () => {
    const { verifier, challenge: c } = pkce();
    const code = await approvedCode(clientA, c);
    expect(await failure(() => exchange(code, verifier, { redirect_uri: LOCALHOST }), [code, verifier])).toMatchObject(
      refused(400, 'invalid_grant')
    );
  });
});

describe('R12 refresh errors', () => {
  test('R12 an unknown refresh token → invalid_grant', async () => {
    const token = `ort_${b64url(43)}`;
    expect(await failure(() => refreshCall(clientA, token), [token])).toMatchObject(refused(400, 'invalid_grant'));
  });

  test('R12 another client’s refresh token → invalid_grant', async () => {
    const { tokens } = await connect(userId, clientA, LOOPBACK);
    expect(await failure(() => refreshCall(clientB, tokens.refresh_token), [tokens.refresh_token])).toMatchObject(
      refused(400, 'invalid_grant')
    );
  });

  // The clock moves, so "exactly now" is in the past by the time the call reads it.
  test.each([
    ['now', 0],
    ['now - 1 s', 1],
  ])('R12 expires_at backdated to %s → invalid_grant', async (label, seconds) => {
    const { tokens } = await connect(userId, clientA, LOOPBACK);
    await withTestSql(
      (sql) => sql`update oauth_refresh_tokens set expires_at = now() - ${seconds} * interval '1 second'
                   where token_hash = ${sha256hex(tokens.refresh_token)}`
    );
    expect({ label, ...(await failure(() => refreshCall(clientA, tokens.refresh_token), [tokens.refresh_token])) }).toMatchObject({
      label,
      ...refused(400, 'invalid_grant'),
    });
  });

  test('R12 after the grant is revoked → invalid_grant', async () => {
    const { tokens } = await connect(userId, clientA, LOOPBACK);
    const grant = await grantOf(tokens.access_token);
    await withTestSql((sql) => sql`update oauth_grants set revoked_at = now(), revoked_reason = 'user' where id = ${grant.id}`);
    expect(await failure(() => refreshCall(clientA, tokens.refresh_token), [tokens.refresh_token])).toMatchObject(
      refused(400, 'invalid_grant')
    );
  });

  test('R12 reuse of a rotated refresh token → invalid_grant, the grant revoked (refresh_reuse), the new pair dead', async () => {
    const { tokens } = await connect(userId, clientA, LOOPBACK);
    const grant = await grantOf(tokens.access_token);
    const rotated = await json(await refreshCall(clientA, tokens.refresh_token));
    const reuse = await failure(() => refreshCall(clientA, tokens.refresh_token), [tokens.refresh_token]);
    expect({
      reuse,
      reason: await revokedReason(grant.id),
      mcp: await mcpStatus(String(rotated.access_token)),
      refresh: (await json(await refreshCall(clientA, String(rotated.refresh_token)))).error,
    }).toMatchObject({ reuse: refused(400, 'invalid_grant'), reason: 'refresh_reuse', mcp: UNAUTHORIZED(), refresh: 'invalid_grant' });
  });

  test('R12 the response scope is the grant’s scopes joined by a space, on exchange and on refresh', async () => {
    const { tokens } = await connect(userId, clientA, LOOPBACK);
    const grant = await grantOf(tokens.access_token);
    await withTestSql(
      (sql) => sql`update oauth_grants set scopes = array['inventory:read', 'inventory:write'] where id = ${grant.id}`
    );
    const rotated = await json(await refreshCall(clientA, tokens.refresh_token));
    expect({ exchange: tokens.scope, refresh: rotated.scope }).toEqual({
      exchange: grant.scopes.join(' '),
      refresh: 'inventory:read inventory:write',
    });
  });

  test('R12 a foreign resource on refresh → 400 invalid_target', async () => {
    const { tokens } = await connect(userId, clientA, LOOPBACK);
    const f = await failure(
      () =>
        tokenCall({
          grant_type: 'refresh_token',
          client_id: clientA,
          refresh_token: tokens.refresh_token,
          resource: 'https://elsewhere.example/api/mcp',
        }),
      [tokens.refresh_token]
    );
    expect(f).toMatchObject(refused(400, 'invalid_target'));
  });
});

describe('R12 revocation endpoint (RFC 7009)', () => {
  test('R12 no token → 400', async () => {
    const res = await revokeCall({ client_id: clientA });
    // inferred: the RFC 7009 / 6749 error code for a missing parameter.
    expect({ status: res.status, error: (await json(res)).error }).toEqual({ status: 400, error: 'invalid_request' });
  });

  test('R12 a token of another client with that client_id → 400 invalid_request; the token still works', async () => {
    const { tokens } = await connect(userId, clientA, LOOPBACK);
    const res = await revokeCall({ token: tokens.access_token, client_id: clientB });
    expect({
      status: res.status,
      error: (await json(res)).error,
      mcp: (await rawPost({ authorization: `Bearer ${tokens.access_token}` })).status,
      refresh: (await refreshCall(clientA, tokens.refresh_token)).status,
    }).toEqual({ status: 400, error: 'invalid_request', mcp: 200, refresh: 200 });
  });

  test.each([
    ['an unknown oat_', () => `oat_${b64url(43)}`],
    ['an unknown ort_', () => `ort_${b64url(43)}`],
    ['garbage', () => 'not-a-token'],
  ])('R12 %s token → 200', async (label, token) => {
    expect({ label, status: (await revokeCall({ token: token(), client_id: clientA })).status }).toEqual({ label, status: 200 });
  });

  test.each([
    ['the refresh token', 'refresh_token'],
    ['the access token', 'access_token'],
  ] as const)('R12 revoking %s kills the access and the refresh token (revoke_endpoint)', async (label, which) => {
    const { tokens } = await connect(userId, clientA, LOOPBACK);
    const grant = await grantOf(tokens.access_token);
    const res = await revokeCall({ token: tokens[which], client_id: clientA });
    expect({
      label,
      status: res.status,
      reason: await revokedReason(grant.id),
      mcp: await mcpStatus(tokens.access_token),
      refresh: (await json(await refreshCall(clientA, tokens.refresh_token))).error,
    }).toEqual({ label, status: 200, reason: 'revoke_endpoint', mcp: UNAUTHORIZED(), refresh: 'invalid_grant' });
  });
});

describe('R12 CORS preflight', () => {
  test.each([
    ['token', '/api/oauth/token'],
    ['register', '/api/oauth/register'],
    ['revoke', '/api/oauth/revoke'],
  ] as Array<[RouteName, string]>)('R12 OPTIONS %s → 204 with allow-methods, -headers, -max-age', async (name, path) => {
    const res = await call(name, path, {
      method: 'OPTIONS',
      headers: {
        origin: 'https://claude.ai',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });
    // inferred: allow-methods lists POST, allow-headers lists content-type (register's JSON needs it).
    expect({
      name,
      status: res.status,
      origin: res.headers.get('access-control-allow-origin'),
      methods: /\bPOST\b/.test(res.headers.get('access-control-allow-methods') ?? ''),
      headers: /content-type/i.test(res.headers.get('access-control-allow-headers') ?? ''),
      maxAge: /^\d+$/.test(res.headers.get('access-control-max-age') ?? ''),
    }).toEqual({ name, status: 204, origin: '*', methods: true, headers: true, maxAge: true });
  });
});

// The pages name the problem in fixed text (they echo neither value today); this pins that no
// client-supplied markup ever reaches them raw (plan-w4.md, Interface: error_description never echoes
// client-supplied text).
describe('R12 the authorize error page never carries client-supplied markup raw', () => {
  const PAYLOAD = `<script>pwn()</script>&"'`;
  test.each([
    ['client_id', (): Params => authorizeParams(`dcr_${PAYLOAD}`, LOOPBACK, pkce().challenge)],
    ['redirect_uri', (): Params => authorizeParams(clientA, `http://127.0.0.1/cb/${PAYLOAD}`, pkce().challenge)],
  ])('R12 a 400 page for a bad %s', async (label, params) => {
    const res = await authorize(params());
    const html = await res.text();
    expect({
      label,
      status: res.status,
      html: (res.headers.get('content-type') ?? '').startsWith('text/html'),
      rawScript: html.includes('<script>pwn()'),
      rawQuotes: html.includes(`</script>&"'`),
    }).toEqual({ label, status: 400, html: true, rawScript: false, rawQuotes: false });
  });
});

describe('R12 pruning (one token call in a hundred)', () => {
  test('R12 expired requests, codes, access and refresh rows and DCR clients idle > 24 h are deleted; the rest kept', async () => {
    const register = async (name: string) => (await registerDcr({ client_name: name, redirect_uris: [LOOPBACK] })).client_id;
    const backdate = (clientId: string, hours: number) =>
      withTestSql(
        (sql) => sql`update oauth_clients set created_at = now() - ${hours} * interval '1 hour' where client_id = ${clientId}`
      );
    const old = await register('Prune old');
    const young = await register('Prune young');
    const withGrant = await register('Prune with grant');
    await connect(userId, withGrant, LOOPBACK);
    // inferred: an unexpired pending request keeps its client, as a grant does.
    const withPending = await register('Prune with pending');
    await authorize(authorizeParams(withPending, LOOPBACK, pkce().challenge));
    await backdate(old, 25);
    await backdate(young, 23);
    await backdate(withGrant, 25);
    await backdate(withPending, 25);

    const expired = await connect(userId, clientA, LOOPBACK);
    const live = await connect(userId, clientA, LOOPBACK);
    const keys = (f: typeof expired) => ({
      request: sha256hex(f.pending.handle),
      code: sha256hex(f.code),
      access: sha256hex(f.tokens.access_token),
      refresh: sha256hex(f.tokens.refresh_token),
    });
    const e = keys(expired);
    await withTestSql(async (sql) => {
      await sql`update oauth_authorization_requests set expires_at = now() - interval '1 second' where handle_hash = ${e.request}`;
      await sql`update oauth_codes set expires_at = now() - interval '1 second' where code_hash = ${e.code}`;
      await sql`update oauth_access_tokens set expires_at = now() - interval '1 second' where token_hash = ${e.access}`;
      await sql`update oauth_refresh_tokens set expires_at = now() - interval '1 second' where token_hash = ${e.refresh}`;
    });

    const trigger = await connect(userId, clientB, LOOPBACK);
    const random = jest.spyOn(Math, 'random').mockReturnValue(0);
    let triggered: number;
    try {
      triggered = (await refreshCall(clientB, trigger.tokens.refresh_token)).status;
    } finally {
      random.mockRestore();
    }

    const state = () =>
      withTestSql(async (sql) => {
        const has = async (table: string, column: string, value: string) =>
          (await sql.unsafe(`select 1 from ${table} where ${column} = $1`, [value])).length > 0;
        const rows = async (k: ReturnType<typeof keys>) => ({
          request: await has('oauth_authorization_requests', 'handle_hash', k.request),
          code: await has('oauth_codes', 'code_hash', k.code),
          access: await has('oauth_access_tokens', 'token_hash', k.access),
          refresh: await has('oauth_refresh_tokens', 'token_hash', k.refresh),
        });
        return {
          clients: {
            old: await has('oauth_clients', 'client_id', old),
            young: await has('oauth_clients', 'client_id', young),
            withGrant: await has('oauth_clients', 'client_id', withGrant),
            withPending: await has('oauth_clients', 'client_id', withPending),
          },
          expired: await rows(e),
          live: await rows(keys(live)),
        };
      });
    // Pruning may finish after the response: wait up to 5 s for the first deletion.
    let s = await state();
    for (const deadline = Date.now() + 5000; s.clients.old && Date.now() < deadline; s = await state()) {
      await new Promise((r) => setTimeout(r, 100));
    }
    expect({ triggered, ...s }).toEqual({
      triggered: 200,
      clients: { old: false, young: true, withGrant: true, withPending: true },
      expired: { request: false, code: false, access: false, refresh: false },
      live: { request: true, code: true, access: true, refresh: true },
    });
  });
});

describe('R23 consent decisions are logged without secrets (one line per decision)', () => {
  const pendingFor = async () => pendingOf(await authorize(authorizeParams(clientA, LOOPBACK, pkce().challenge)));
  const decisionLines = (lines: string[]) => lines.filter((l) => l.includes('oauth decision'));

  // inferred: the line reads `oauth decision client=<id> grant=<id> outcome=<word>`, approve → `approved`,
  // deny → `denied` (the format the token lines share, observed in the run log).
  test('R12 R23 approve and deny each log their outcome with the client ID; approve names the grant', async () => {
    const p1 = await pendingFor();
    const approve = await logged(() => decide(userId, p1, 'approve'));
    const code = new URL(approve.result.headers.get('location') ?? 'x:').searchParams.get('code') ?? '';
    const grantId = String(await grantIdOfCode(code));
    const p2 = await pendingFor();
    const deny = await logged(() => decide(userId, p2, 'deny'));
    const secrets = [p1.handle, p1.csrf, code, p2.handle, p2.csrf];
    const all = [...approve.lines, ...deny.lines];
    expect({
      statuses: [approve.result.status, deny.result.status],
      approve: decisionLines(approve.lines).some(
        (l) => l.includes(`client=${clientA}`) && l.includes(grantId) && l.includes('outcome=approved')
      ),
      deny: decisionLines(deny.lines).some((l) => l.includes(`client=${clientA}`) && l.includes('outcome=denied')),
      leaked: secrets.filter((s) => all.some((l) => l.includes(s))),
    }).toEqual({ statuses: [303, 303], approve: true, deny: true, leaked: [] });
  });

  // Refusals for a foreign Origin or a csrf mismatch log nothing: tests/known_bugs/r23-refused-decision-log.test.ts.
  // inferred: a refused decision logs one `oauth decision` line whose outcome is neither approved nor denied.
  test('R12 R23 a replayed decision → 400, one outcome line, no secrets', async () => {
    const p = await pendingFor();
    await decide(userId, p, 'approve');
    const replay = await logged(() => decide(userId, p, 'approve'));
    const lines = decisionLines(replay.lines);
    expect({
      status: replay.result.status,
      outcomeLines: lines.filter((l) => /outcome=/.test(l) && !/outcome=(approved|denied)/.test(l)).length,
      leaked: [p.handle, p.csrf].filter((s) => replay.lines.some((l) => l.includes(s))),
    }).toEqual({ status: 400, outcomeLines: 1, leaked: [] });
  });
});

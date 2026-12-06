import { readFileSync } from 'node:fs';
import { Session } from '../../support/client';
import { withTestSql } from '../../support/sql';
import {
  approve,
  exchange,
  freshIp,
  refresh,
  registerClient,
  revokeRequest,
  sha256hex,
  type Tokens,
} from '../../support/oauth';

// R23 (plan-w4.md, Interface → Logging; Tests → R23): after full flows the server log holds the token
// endpoint's lines (client ID, grant type, outcome) but no code, token, verifier, csrf or handle; the
// OAuth tables hold those secrets only as SHA-256 hex.

const readLog = () => {
  const path = process.env.E2E_SERVER_LOG;
  if (!path) throw new Error('E2E_SERVER_LOG unset: run through jest.e2e.config.mjs');
  return readFileSync(path, 'utf8');
};
async function logContaining(needle: string, timeoutMs = 5000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const log = readLog();
    if (log.includes(needle) || Date.now() > deadline) return log;
    await new Promise((r) => setTimeout(r, 100));
  }
}

const TABLES = [
  'oauth_clients',
  'oauth_authorization_requests',
  'oauth_grants',
  'oauth_codes',
  'oauth_refresh_tokens',
  'oauth_access_tokens',
];

test('R23 secrets of a full flow never reach the log or an OAuth table; their hashes do', async () => {
  const browser = await Session.newUser();
  const ip = freshIp();
  const client = await registerClient(ip);
  const a = await approve(browser, client);
  const t1 = (await exchange(ip, client.client_id, a)).body as unknown as Tokens;
  const t2 = (await refresh(ip, client.client_id, t1.refresh_token)).body as unknown as Tokens;
  await refresh(ip, client.client_id, t1.refresh_token); // reuse: logged as an outcome
  const b = await approve(browser, client);
  const t3 = (await exchange(ip, client.client_id, b)).body as unknown as Tokens;
  await revokeRequest(ip, { token: t3.access_token });
  const c = await approve(browser, client);
  const t4 = (await exchange(ip, client.client_id, c)).body as unknown as Tokens;

  const secrets: Record<string, string> = {
    code3: c.code,
    handle3: c.pending.handle,
    csrf3: c.pending.csrfCookie,
    access4: t4.access_token,
    refresh4: t4.refresh_token,
    code: a.code,
    code2: b.code,
    verifier: a.verifier,
    verifier2: b.verifier,
    csrf: a.pending.csrfCookie,
    handle: a.pending.handle,
    access1: t1.access_token,
    refresh1: t1.refresh_token,
    access2: t2.access_token,
    refresh2: t2.refresh_token,
    access3: t3.access_token,
    refresh3: t3.refresh_token,
  };
  expect(Object.values(secrets).every((s) => typeof s === 'string' && s.length >= 43)).toBe(true);

  // The token endpoint's lines must be there, or the absence checks prove nothing.
  // inferred: a line names the grant type by its grant_type value.
  const log = await logContaining(client.client_id);
  const lines = log.split('\n').filter((l) => l.includes(client.client_id));
  expect({
    authorizationCode: lines.some((l) => l.includes('authorization_code')),
    refreshToken: lines.some((l) => l.includes('refresh_token')),
  }).toEqual({ authorizationCode: true, refreshToken: true });

  const final = readLog();
  expect(Object.fromEntries(Object.entries(secrets).map(([k, v]) => [k, final.includes(v)]))).toEqual(
    Object.fromEntries(Object.keys(secrets).map((k) => [k, false]))
  );
  expect(/\b(oat|ort|oac)_[A-Za-z0-9_-]{43}/.test(final)).toBe(false);

  const dump = await withTestSql(async (sql) => {
    const parts: string[] = [];
    for (const t of TABLES) {
      const rows = await sql.unsafe(`select row_to_json(x)::text as j from ${t} x`);
      parts.push(...rows.map((r) => String(r.j)));
    }
    return parts.join('\n');
  });
  expect(Object.fromEntries(Object.entries(secrets).map(([k, v]) => [k, dump.includes(v)]))).toEqual(
    Object.fromEntries(Object.keys(secrets).map((k) => [k, false]))
  );
  // A live grant's rows: its used (unexpired) code, consumed request and current tokens.
  const hashed = ['code3', 'handle3', 'csrf3', 'access4', 'refresh4'];
  expect(Object.fromEntries(hashed.map((k) => [k, dump.includes(sha256hex(secrets[k]))]))).toEqual(
    Object.fromEntries(hashed.map((k) => [k, true]))
  );
});

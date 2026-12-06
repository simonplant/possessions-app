import { Session } from '../../support/client';
import { challenge, createKey, rawMcp } from '../../support/mcp';
import {
  approve,
  connected,
  freshIp,
  grantsOf,
  mcpWith,
  refresh,
  registerClient,
  revokeRequest,
} from '../../support/oauth';

// R12 revocation (RFC 7009; plan-w4.md, Interface → Revocation) and R13's grants API (Grants for the
// web): revoking either token of a grant kills both; unknown tokens → 200; a mismatched client_id → 400
// with nothing revoked. The grants API lists unrevoked grants that issued tokens.

const dead = async (ip: string, clientId: string, t: { access_token: string; refresh_token: string }) => {
  const mcp = await mcpWith(t.access_token);
  const r = await refresh(ip, clientId, t.refresh_token);
  return {
    mcp: mcp.status,
    challenge: mcp.headers.get('www-authenticate'),
    refresh: r.body.error,
  };
};
const DEAD = () => ({ mcp: 401, challenge: challenge(), refresh: 'invalid_grant' });

describe('R12 revoke', () => {
  test.each(['access_token', 'refresh_token'] as const)(
    'R12 revoking the %s kills both tokens of the grant (revoked_reason revoke_endpoint)',
    async (which) => {
      const browser = await Session.newUser();
      const { ip, client, tokens } = await connected(browser);
      const res = await revokeRequest(ip, { token: tokens[which], token_type_hint: 'access_token' });
      expect({
        status: res.status,
        cache: res.headers.get('cache-control'),
        cors: res.headers.get('access-control-allow-origin'),
      }).toEqual({ status: 200, cache: 'no-store', cors: '*' });
      expect(await dead(ip, client.client_id, tokens)).toEqual(DEAD());
      expect((await grantsOf(browser.email)).map((g) => g.revoked_reason)).toEqual(['revoke_endpoint']);
    }
  );

  test('R12 another client’s client_id → 400 invalid_request; the token still works', async () => {
    const browser = await Session.newUser();
    const { ip, tokens } = await connected(browser);
    const stranger = await registerClient(ip);
    const res = await revokeRequest(ip, { token: tokens.access_token, client_id: stranger.client_id });
    expect({ status: res.status, error: res.body.error }).toEqual({ status: 400, error: 'invalid_request' });
    expect((await mcpWith(tokens.access_token)).status).toBe(200);
    expect((await grantsOf(browser.email)).map((g) => g.revoked_at)).toEqual([null]);
  });

  test.each([
    ['an unknown oat_', () => `oat_${'q'.repeat(43)}`],
    ['an unknown ort_', () => `ort_${'q'.repeat(43)}`],
    ['garbage', () => 'not-a-token'],
  ])('R12 %s → 200; the user’s live grant is untouched', async (_l, token) => {
    const browser = await Session.newUser();
    const { ip, tokens } = await connected(browser);
    const res = await revokeRequest(ip, { token: token() });
    expect(res.status).toBe(200);
    expect((await mcpWith(tokens.access_token)).status).toBe(200);
  });

  test('R12 a pos_ API key sent to revoke → 200 and the key keeps working', async () => {
    const browser = await Session.newUser();
    const { ip } = await connected(browser);
    const key = await createKey(browser);
    expect((await revokeRequest(ip, { token: key.key })).status).toBe(200);
    expect((await rawMcp({ authorization: `Bearer ${key.key}` })).status).toBe(200);
  });
});

type GrantOut = {
  id: string;
  clientId: string;
  clientName: string;
  clientKind: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
};

describe('R13 grants API', () => {
  test('R13 GET lists a connection that issued tokens, not one only approved', async () => {
    const browser = await Session.newUser();
    const { client } = await connected(browser);
    const pendingOnly = await registerClient(freshIp());
    await approve(browser, pendingOnly);
    const res = await browser.fetch('/api/oauth/grants');
    const { data } = (await res.json()) as { data: GrantOut[] };
    expect(
      data.map((g) => ({
        ...g,
        id: typeof g.id,
        scopes: [...g.scopes].sort(),
        createdAt: Number.isNaN(Date.parse(g.createdAt)),
        // plan-w5.md, Settings: grants carry last used; a connection that issued a token has one.
        lastUsedAt: g.lastUsedAt === null ? null : Number.isNaN(Date.parse(g.lastUsedAt)),
      }))
    ).toEqual([
      {
        id: 'string',
        clientId: client.client_id,
        clientName: client.client_name,
        clientKind: 'dcr',
        scopes: ['inventory:read', 'inventory:write'],
        createdAt: false,
        lastUsedAt: false,
      },
    ]);
  });

  test('R13 DELETE → { success: true }; the connection’s tokens stop working; the list is empty', async () => {
    const browser = await Session.newUser();
    const { ip, client, tokens } = await connected(browser);
    const { data } = (await (await browser.fetch('/api/oauth/grants')).json()) as { data: GrantOut[] };
    const res = await browser.fetch(`/api/oauth/grants/${data[0].id}`, { method: 'DELETE' });
    expect({ status: res.status, body: await res.json() }).toEqual({ status: 200, body: { success: true } });
    expect(await dead(ip, client.client_id, tokens)).toEqual(DEAD());
    const after = (await (await browser.fetch('/api/oauth/grants')).json()) as { data: GrantOut[] };
    expect(after.data).toEqual([]);
    expect((await grantsOf(browser.email)).map((g) => g.revoked_reason)).toEqual(['user']);
  });

  test('R13 another user’s grant or an unknown id → 404; the grant keeps working', async () => {
    const owner = await Session.newUser();
    const { tokens } = await connected(owner);
    const { data } = (await (await owner.fetch('/api/oauth/grants')).json()) as { data: GrantOut[] };
    const intruder = await Session.newUser();
    const theirs = await intruder.fetch(`/api/oauth/grants/${data[0].id}`, { method: 'DELETE' });
    const unknown = await intruder.fetch(`/api/oauth/grants/${crypto.randomUUID()}`, { method: 'DELETE' });
    expect({ theirs: theirs.status, unknown: unknown.status }).toEqual({ theirs: 404, unknown: 404 });
    expect((await mcpWith(tokens.access_token)).status).toBe(200);
  });
});

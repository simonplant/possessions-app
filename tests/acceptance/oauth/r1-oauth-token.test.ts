import { Session } from '../../support/client';
import { Agent, challenge } from '../../support/mcp';
import { withTestSql } from '../../support/sql';
import {
  TokenAgent,
  connected,
  expireAccessToken,
  grantOfAccessToken,
  mcpWith,
  refresh,
  revokeRequest,
  type Tokens,
} from '../../support/oauth';

// R1 with OAuth (plan-w4.md, Interface → Principal): a live `oat_` for this resource works on both
// protocol revisions; any other `oat_` is the W3 401 with the exact challenge and a body saying
// "a valid bearer token is required"; `pos_` keys still work.

let browser: Session;
beforeAll(async () => {
  browser = await Session.newUser();
});

test.each(['modern', 'legacy'] as const)('R1 a live oat_ lists the 20 tools on the %s client', async (era) => {
  const { tokens } = await connected(browser);
  const agent = await TokenAgent.connect(tokens.access_token, era);
  const tools = await agent.listTools();
  await agent.close();
  expect(tools.length).toBe(20);
});

type Case = [label: string, token: () => Promise<string>];
const CASES: Case[] = [
  [
    'expired (row edit)',
    async () => {
      const { tokens } = await connected(browser);
      await expireAccessToken(tokens.access_token);
      return tokens.access_token;
    },
  ],
  [
    'revoked at the revocation endpoint',
    async () => {
      const { ip, tokens } = await connected(browser);
      await revokeRequest(ip, { token: tokens.access_token });
      return tokens.access_token;
    },
  ],
  [
    'from a grant whose rotated refresh token was reused',
    async () => {
      const { ip, client, tokens } = await connected(browser);
      const next = (await refresh(ip, client.client_id, tokens.refresh_token)).body as unknown as Tokens;
      await refresh(ip, client.client_id, tokens.refresh_token);
      return next.access_token;
    },
  ],
  [
    'for another resource (grant.resource edited)',
    async () => {
      const { tokens } = await connected(browser);
      const grant = await grantOfAccessToken(tokens.access_token);
      await withTestSql(
        (sql) => sql`update oauth_grants set resource = 'https://other.example/api/mcp' where id = ${grant.id}`
      );
      return tokens.access_token;
    },
  ],
  [
    'from a grant revoked by the user (grants API)',
    async () => {
      const { tokens } = await connected(browser);
      const grant = await grantOfAccessToken(tokens.access_token);
      await browser.fetch(`/api/oauth/grants/${grant.id}`, { method: 'DELETE' });
      return tokens.access_token;
    },
  ],
  ['garbage with the oat_ prefix', async () => `oat_${'g'.repeat(43)}`],
  [
    'a live token with one character changed',
    async () => {
      const { tokens } = await connected(browser);
      const t = tokens.access_token;
      return `${t.slice(0, -1)}${t.endsWith('A') ? 'B' : 'A'}`;
    },
  ],
  [
    'a refresh token presented as a bearer',
    async () => (await connected(browser)).tokens.refresh_token,
  ],
];

describe('R1 rejected oat_ → 401 with the exact W3 challenge', () => {
  test.each(CASES)('R1 %s', async (label, make) => {
    const token = await make();
    const res = await mcpWith(token);
    const body = await res.text();
    expect({
      label,
      status: res.status,
      challenge: res.headers.get('www-authenticate'),
      says: body.includes('a valid bearer token is required'),
    }).toEqual({ label, status: 401, challenge: challenge(), says: true });
  });
});

test('R1 a pos_ key still works alongside OAuth grants of the same user', async () => {
  await connected(browser);
  const agent = await Agent.connect(browser);
  expect((await agent.listTools()).length).toBe(20);
  await agent.ok('inventory_summary', {});
  await agent.close();
});

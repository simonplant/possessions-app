import { createTestUser } from '../../support/users';
import {
  bootOAuth,
  connect,
  grantOf,
  json,
  refreshCall,
  registerDcr,
  tokenAgent,
} from '../../support/oauth-inproc';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// R10 for OAuth principals (plan-w4.md, Interface → Principal: keyed on the grant, so the R10 bucket
// survives rotation): MCP_RATE_LIMIT_PER_MINUTE calls per grant per minute, whichever access token of the
// grant makes them. Another grant of the same user and client is unaffected.

const LIMIT = 3;
const LOOPBACK = 'http://127.0.0.1/callback';
let userId: string;
let clientId: string;

beforeAll(async () => {
  await bootOAuth({ MCP_RATE_LIMIT_PER_MINUTE: String(LIMIT) });
  userId = (await createTestUser()).userId;
  clientId = (await registerDcr({ client_name: 'Limited agent', redirect_uris: [LOOPBACK] })).client_id;
});

const limited = (r: { structuredContent?: unknown }) =>
  (r.structuredContent as { code?: string } | undefined)?.code === 'RATE_LIMITED';

test('R10 LIMIT calls on one access token, then a refresh: the new token’s next call is RATE_LIMITED; another grant is not', async () => {
  // A run straddling a minute boundary lands in a fresh window, so it starts over once.
  let outcome: { before: boolean[]; afterRotation: boolean; otherGrant: boolean } | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { tokens } = await connect(userId, clientId, LOOPBACK);
    const first = await tokenAgent(userId, tokens.access_token);
    const before: boolean[] = [];
    for (let i = 0; i < LIMIT; i++) before.push(limited(await first.call('inventory_summary', {})));
    await first.close();

    const rotated = await json(await refreshCall(clientId, tokens.refresh_token));
    const second = await tokenAgent(userId, String(rotated.access_token));
    const afterRotation = limited(await second.call('inventory_summary', {}));
    await second.close();

    const other = await connect(userId, clientId, LOOPBACK);
    const third = await tokenAgent(userId, other.tokens.access_token);
    const otherGrant = limited(await third.call('inventory_summary', {}));
    await third.close();

    expect((await grantOf(other.tokens.access_token)).id).not.toBe((await grantOf(tokens.access_token)).id);
    outcome = { before, afterRotation, otherGrant };
    if (afterRotation) break;
  }
  expect(outcome).toEqual({ before: Array(LIMIT).fill(false), afterRotation: true, otherGrant: false });
});

import { Session } from '../../support/client';
import { Agent, challenge, createKey, rawMcp, revokeKey, type ApiKey } from '../../support/mcp';
import { withTestSql } from '../../support/sql';

// R1: every MCP request carries a bearer token; anything but a live `pos_` key is HTTP 401 with the exact
// WWW-Authenticate challenge (plan-w3.md, Authentication). `oat_` tokens are 401 until W4.

let owner: Session;
let revoked: ApiKey;
let expired: ApiKey;

beforeAll(async () => {
  owner = await Session.newUser();
  revoked = await createKey(owner);
  await revokeKey(owner, revoked.id);
  expired = await createKey(owner, 'read_write', { expiresInDays: 1 });
  await withTestSql(
    (sql) =>
      sql`update api_keys set expires_at = now() - interval '2 days' where id = ${expired.id}`
  );
});

describe('R1 rejected credentials → 401 with the exact WWW-Authenticate', () => {
  const cases: Array<[string, () => Record<string, string>]> = [
    ['no Authorization header', () => ({})],
    ['Basic scheme', () => ({ authorization: 'Basic dXNlcjpwYXNz' })],
    ['Bearer with no token', () => ({ authorization: 'Bearer' })],
    ['bare key without the Bearer scheme', () => ({ authorization: revoked.key })],
    ['unknown pos_ key', () => ({ authorization: `Bearer pos_${'A'.repeat(32)}` })],
    ['revoked key', () => ({ authorization: `Bearer ${revoked.key}` })],
    ['expired key', () => ({ authorization: `Bearer ${expired.key}` })],
    ['an oat_ token', () => ({ authorization: `Bearer oat_${'B'.repeat(40)}` })],
  ];

  test.each(cases)('R1 %s', async (label, headers) => {
    const res = await rawMcp(headers());
    expect({ label, status: res.status, challenge: res.headers.get('www-authenticate') }).toEqual({
      label,
      status: 401,
      challenge: challenge(),
    });
  });
});

describe('R1 a live key is accepted', () => {
  test('R1 a read_write key connects and lists tools on both eras', async () => {
    for (const era of ['modern', 'legacy'] as const) {
      const a = await Agent.connect(owner, { era });
      expect({ era, tools: (await a.listTools()).length }).toEqual({ era, tools: 20 });
      await a.close();
    }
  });

  test('R1 a key that expires in the future works; the same key once expired is 401', async () => {
    const key = await createKey(owner, 'read', { expiresInDays: 1 });
    const a = await Agent.connect(owner, { key });
    expect((await a.listTools()).length).toBe(20);
    await a.close();

    await withTestSql(
      (sql) => sql`update api_keys set expires_at = now() - interval '2 days' where id = ${key.id}`
    );
    const res = await rawMcp({ authorization: `Bearer ${key.key}` });
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toBe(challenge());
  });

  test('R1 revoking a working key turns it into a 401', async () => {
    const key = await createKey(owner);
    const live = await rawMcp({ authorization: `Bearer ${key.key}` });
    expect(live.status).toBe(200);
    await revokeKey(owner, key.id);
    const res = await rawMcp({ authorization: `Bearer ${key.key}` });
    expect({ status: res.status, challenge: res.headers.get('www-authenticate') }).toEqual({
      status: 401,
      challenge: challenge(),
    });
  });
});

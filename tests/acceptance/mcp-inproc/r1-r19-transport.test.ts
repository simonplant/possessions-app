import { createTestUser } from '../../support/users';
import {
  InprocAgent,
  appOrigin,
  boot,
  challenge,
  expire,
  mintKey,
  rawPost,
  revoke,
} from '../../support/inproc-mcp';

// R1 and R19 at the route, in process: anything but a live `pos_` key is HTTP 401 with the exact
// WWW-Authenticate challenge built from APP_URL; a foreign Origin is 403; the app's own Origin, a
// localhost Origin outside production, and no Origin pass.

const APP = 'https://possessions-inproc.example.test';
let userId: string;
beforeAll(async () => {
  await boot({ NEXT_PUBLIC_APP_URL: APP, MCP_RATE_LIMIT_PER_MINUTE: '1000' });
  userId = (await createTestUser()).userId;
});

describe('R1 rejected credentials → 401 with the exact challenge', () => {
  const cases: Array<[string, () => Promise<Record<string, string>>]> = [
    ['no Authorization header', async () => ({})],
    ['Basic scheme', async () => ({ authorization: 'Basic dXNlcjpwYXNz' })],
    ['Bearer with no token', async () => ({ authorization: 'Bearer' })],
    ['Bearer with an empty token', async () => ({ authorization: 'Bearer ' })],
    [
      'a live key without the Bearer scheme',
      async () => ({ authorization: (await mintKey(userId)).key }),
    ],
    ['unknown pos_ key', async () => ({ authorization: `Bearer pos_${'A'.repeat(32)}` })],
    [
      'revoked key',
      async () => {
        const k = await mintKey(userId);
        await revoke(k, userId);
        return { authorization: `Bearer ${k.key}` };
      },
    ],
    [
      'expired key',
      async () => {
        const k = await mintKey(userId);
        await expire(k);
        return { authorization: `Bearer ${k.key}` };
      },
    ],
    ['an oat_ token', async () => ({ authorization: `Bearer oat_${'B'.repeat(40)}` })],
  ];

  test.each(cases)('R1 %s', async (label, headers) => {
    const res = await rawPost(await headers());
    expect({ label, status: res.status, challenge: res.headers.get('www-authenticate') }).toEqual({
      label,
      status: 401,
      challenge: challenge(),
    });
  });

  test('R1 a live key is 200 on initialize; the same key revoked is 401', async () => {
    const k = await mintKey(userId);
    const live = await rawPost({ authorization: `Bearer ${k.key}` });
    expect(live.status).toBe(200);
    await revoke(k, userId);
    const dead = await rawPost({ authorization: `Bearer ${k.key}` });
    expect({ status: dead.status, challenge: dead.headers.get('www-authenticate') }).toEqual({
      status: 401,
      challenge: challenge(),
    });
  });

  test('R1 every key scope connects and lists the seventeen tools', async () => {
    for (const scope of ['read', 'write', 'read_write'] as const) {
      const a = await InprocAgent.connect({ userId, scope });
      expect({ scope, tools: (await a.listTools()).length }).toEqual({ scope, tools: 17 });
      await a.close();
    }
  });
});

describe('R19 Origin', () => {
  let key: string;
  beforeAll(async () => {
    key = (await mintKey(userId)).key;
  });

  // inferred: `null` has no host, so it is not APP_URL's host.
  test.each([
    'https://evil.example',
    'https://possessions-inproc.example.test.evil.example',
    'https://evil.example/possessions-inproc.example.test',
    'null',
  ])('R19 Origin %s with a valid key → 403', async (origin) => {
    const res = await rawPost({ authorization: `Bearer ${key}`, origin });
    expect({ origin, status: res.status }).toEqual({ origin, status: 403 });
  });

  test('R19 a foreign Origin is 403 even without credentials', async () => {
    const res = await rawPost({ origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });

  // Outside production (jest runs NODE_ENV=test), localhost and 127.0.0.1 pass (plan-w3.md, Origin).
  test.each([
    ['APP_URL', () => appOrigin()],
    ['localhost', () => 'http://localhost:3000'],
    ['127.0.0.1', () => 'http://127.0.0.1:3000'],
  ])('R19 Origin %s with a valid key → 200', async (_l, origin) => {
    const res = await rawPost({ authorization: `Bearer ${key}`, origin: origin() });
    expect(res.status).toBe(200);
  });

  test('R19 no Origin with a valid key → 200', async () => {
    expect((await rawPost({ authorization: `Bearer ${key}` })).status).toBe(200);
  });
});

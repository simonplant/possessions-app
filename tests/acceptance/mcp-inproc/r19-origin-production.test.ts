import { createTestUser } from '../../support/users';
import { boot, mintKey, rawPost } from '../../support/inproc-mcp';

// R19 in production: only APP_URL's host passes the Origin check; the localhost allowance is for
// development (plan-w3.md, Origin). No Origin passes.

const APP = 'https://inventory.inproc.example';
let key: string;
const env = process.env as Record<string, string | undefined>;
const nodeEnv = env.NODE_ENV;

beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: APP,
    MCP_RATE_LIMIT_PER_MINUTE: '1000',
    NODE_ENV: 'production',
  });
  key = (await mintKey((await createTestUser()).userId)).key;
});
afterAll(() => {
  env.NODE_ENV = nodeEnv;
});

describe('R19 Origin in production', () => {
  test.each(['http://localhost:3000', 'http://127.0.0.1:3000', 'https://evil.example'])(
    'R19 Origin %s → 403',
    async (origin) => {
      const res = await rawPost({ authorization: `Bearer ${key}`, origin });
      expect({ origin, status: res.status }).toEqual({ origin, status: 403 });
    }
  );

  test('R19 APP_URL and no Origin → 200', async () => {
    const own = await rawPost({ authorization: `Bearer ${key}`, origin: APP });
    const none = await rawPost({ authorization: `Bearer ${key}` });
    expect({ own: own.status, none: none.status }).toEqual({ own: 200, none: 200 });
  });
});

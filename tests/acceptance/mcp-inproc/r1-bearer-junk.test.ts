import { createTestUser } from '../../support/users';
import { boot, challenge, mintKey, rawPost } from '../../support/inproc-mcp';

// R1 (plan-w3.md, Authentication): only `Authorization: Bearer pos_…` with a live key passes. A live
// key behind a malformed scheme, or with characters before `pos_`, is not that header: 401 with the
// exact challenge.

let live: string;
beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  live = (await mintKey((await createTestUser()).userId)).key;
});

test('the live key as `Bearer <key>` → 200', async () => {
  expect(live.startsWith('pos_')).toBe(true);
  expect((await rawPost({ authorization: `Bearer ${live}` })).status).toBe(200);
});

test.each([
  ['junk before the scheme ("xBearer")', () => `xBearer ${live}`],
  ['junk before pos_', () => `Bearer x${live}`],
  ['the key without its pos_ prefix', () => `Bearer ${live.slice('pos_'.length)}`],
  ['the key under another prefix', () => `Bearer oat_${live.slice('pos_'.length)}`],
])('%s → 401 with the exact challenge', async (label, header) => {
  const res = await rawPost({ authorization: header() });
  expect({ label, status: res.status, challenge: res.headers.get('www-authenticate') }).toEqual({
    label,
    status: 401,
    challenge: challenge(),
  });
});

import { freshIp, postRegister } from '../../support/oauth';

// R10 (plan-w4.md, Interface → Rate limits): `/api/oauth/*` is limited per forwarded IP,
// RATE_LIMIT_OAUTH_LIMIT (default 60, unset on the test server) per 60 s; over it, 429 with Retry-After.
// Another address is unaffected.

const LIMIT = 60;
const register = (ip: string) =>
  postRegister(ip, { client_name: 'Limit probe', redirect_uris: ['https://agent.example/cb'] });

describe('R10 OAuth endpoints per IP', () => {
  test('R10 61 registrations from one address: 60 → 201, the 61st → 429 with Retry-After; another address → 201', async () => {
    // A run straddling the window's end starts over once.
    let statuses: number[] = [];
    let last: Awaited<ReturnType<typeof register>> | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const ip = freshIp();
      statuses = [];
      for (let i = 0; i <= LIMIT; i++) {
        last = await register(ip);
        statuses.push(last.status);
      }
      if (statuses[LIMIT] === 429) break;
    }
    expect({
      first: statuses.slice(0, LIMIT).every((s) => s === 201),
      over: statuses[LIMIT],
    }).toEqual({ first: true, over: 429 });
    const retryAfter = Number(last?.headers.get('retry-after'));
    expect(Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 60).toBe(true);

    expect((await register(freshIp())).status).toBe(201);
  });
});

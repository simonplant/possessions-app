import { NextRequest } from 'next/server';

// R10 (CONTRACT: OAuth endpoints are rate-limited per IP), plan-w10.md Design → Client address and Tests row 1:
// the proxy keys its per-IP limit on the X-Forwarded-For entry TRUSTED_PROXY_HOPS places from the right
// (default 1); 0 ignores X-Forwarded-For and X-Real-IP; fewer entries than hops → the leftmost; a malformed
// value behaves as 1. Driven through the real src/proxy.ts export with NextRequests on /api/oauth/register,
// whose limit is RATE_LIMIT_OAUTH_LIMIT per window (plan-w4.md, Rate limits); over it, 429.
// inferred: the limiter's window starts at a bucket's first request, so a sequence sent within milliseconds
// stays inside one window (the limiter has no clock the plans name for injection).

const APP = 'https://inventory.inproc.example';
const LIMIT = 2;

type Proxy = (req: NextRequest, ctx?: unknown) => Promise<Response | undefined> | Response | undefined;

/** A fresh proxy module per case, so env read at load or per call sees the case's TRUSTED_PROXY_HOPS. */
function loadProxy(hops: string | undefined): Proxy {
  process.env.AUTH_SECRET ??= 'inproc-client-address-secret-0123456789ab';
  process.env.NEXT_PUBLIC_APP_URL = APP;
  process.env.RATE_LIMIT_OAUTH_LIMIT = String(LIMIT);
  if (hops === undefined) delete process.env.TRUSTED_PROXY_HOPS;
  else process.env.TRUSTED_PROXY_HOPS = hops;
  jest.resetModules();
  const mod = jest.requireActual<{ proxy?: Proxy; default?: Proxy }>('@/proxy');
  const fn = mod.proxy ?? mod.default;
  if (!fn) throw new Error('src/proxy.ts exports neither proxy nor default');
  return fn;
}

afterAll(() => {
  delete process.env.TRUSTED_PROXY_HOPS;
});

/** Addresses unique to this run, so no case shares a bucket with another even if the store is global. */
let seq = 0;
const run = Math.floor(Math.random() * 200) + 20;
const addr = () => {
  seq++;
  return `198.${run}.${Math.floor(seq / 250)}.${(seq % 250) + 1}`;
};

/** POSTs a registration through the proxy per header set; true where the proxy answered 429. */
async function limited(proxy: Proxy, sends: Array<Record<string, string>>) {
  const out: boolean[] = [];
  for (const headers of sends) {
    const req = new NextRequest(new URL('/api/oauth/register', APP), {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ client_name: 'Address probe', redirect_uris: ['https://agent.example/cb'] }),
    });
    const res = await proxy(req, {});
    out.push(res?.status === 429);
  }
  return out;
}
const xff = (...entries: string[]) => ({ 'x-forwarded-for': entries.join(', ') });

describe('R10 control: one-entry X-Forwarded-For', () => {
  test('R10 the third request from one address → 429 with Retry-After; another address is not limited', async () => {
    const proxy = loadProxy('1');
    const a = addr();
    expect(await limited(proxy, [xff(a), xff(a), xff(a), xff(addr())])).toEqual([false, false, true, false]);
    const req = new NextRequest(new URL('/api/oauth/register', APP), { method: 'POST', headers: xff(a) });
    const res = await proxy(req, {});
    const retryAfter = Number(res?.headers.get('retry-after'));
    expect({ status: res?.status, retryAfter: Number.isInteger(retryAfter) && retryAfter >= 1 }).toEqual({
      status: 429,
      retryAfter: true,
    });
  });
});

// One sequence for every value that means hops 1. Requests 1, 2 and 4 share the rightmost entry R behind
// different forged leftmost entries; request 3 has rightmost S behind a leftmost already used.
//   hops 1 (rightmost):  R R S R → [F F F T]
//   leftmost:            f1 f2 f1 f3 → [F F F F]
//   hops 0 (one bucket): → [F F T T]
const HOPS_ONE: Array<[string, string | undefined]> = [
  ['1', '1'],
  ['unset', undefined],
  ["''", ''],
  ["'abc'", 'abc'],
  ["'-1'", '-1'],
  ["'1.5'", '1.5'],
];

describe('R10 TRUSTED_PROXY_HOPS 1 and every value that falls back to it: the rightmost entry is the client', () => {
  test.each(HOPS_ONE)(
    'R10 hops %s: forged leftmost entries with one rightmost share a bucket; another rightmost is separate',
    async (_label, hops) => {
      const proxy = loadProxy(hops);
      const [f1, f2, f3, r, s] = [addr(), addr(), addr(), addr(), addr()];
      expect(await limited(proxy, [xff(f1, r), xff(f2, r), xff(f1, s), xff(f3, r)])).toEqual([
        false,
        false,
        false,
        true,
      ]);
    }
  );
});

// inferred: in process the request carries no socket address, so "X-Forwarded-For and X-Real-IP ignored" is
// observable as requests with distinct values in both headers sharing one bucket.
test('R10 hops 0: distinct X-Forwarded-For and X-Real-IP do not separate requests', async () => {
  const proxy = loadProxy('0');
  const send = () => ({ ...xff(addr(), addr()), 'x-real-ip': addr() });
  expect(await limited(proxy, [send(), send(), send()])).toEqual([false, false, true]);
});

// hops 2: the second entry from the right.
//   second-from-right: C1 C1 C2 C1 → [F F F T]
//   rightmost:         P  Q  P  R  → [F F F F]
//   leftmost:          A  B  A  D  → [F F F F]
test('R10 hops 2: the second entry from the right is the client', async () => {
  const proxy = loadProxy('2');
  const [a, b, d, c1, c2, p, q, r] = [addr(), addr(), addr(), addr(), addr(), addr(), addr(), addr()];
  expect(await limited(proxy, [xff(a, c1, p), xff(b, c1, q), xff(a, c2, p), xff(d, c1, r)])).toEqual([
    false,
    false,
    false,
    true,
  ]);
});

// hops 3 with two entries → the leftmost.
//   leftmost:  L  L  L2 L  → [F F F T]
//   rightmost: M1 M2 M1 M3 → [F F F F]
test('R10 hops 3, two entries: the leftmost entry is the client', async () => {
  const proxy = loadProxy('3');
  const [l, l2, m1, m2, m3] = [addr(), addr(), addr(), addr(), addr()];
  expect(await limited(proxy, [xff(l, m1), xff(l, m2), xff(l2, m1), xff(l, m3)])).toEqual([
    false,
    false,
    false,
    true,
  ]);
});

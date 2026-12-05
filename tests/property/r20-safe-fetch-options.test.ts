import { createSafeFetch } from '@/lib/safe-fetch';
import { startFakeNetwork, type FakeNetwork } from '../support/fake-network';

// R20 safe-fetch options (plan-w4.md, Safe fetch): `(url, opts?: { maxBytes, maxRedirects, timeoutMs,
// accept }) => { bytes, contentType, cacheControl }`; defaults are the W3 behaviour (10 MB, 3, 10 s,
// `*/*`). `maxRedirects: 0` makes any redirect a remote failure ("the server redirected").

type Options = { maxBytes?: number; maxRedirects?: number; timeoutMs?: number; accept?: string };
type SafeFetch = (
  url: string,
  opts?: Options
) => Promise<{ bytes: Uint8Array; contentType: string; cacheControl?: string | null }>;

let net: FakeNetwork;
let safeFetch: SafeFetch;
beforeAll(async () => {
  net = await startFakeNetwork();
  safeFetch = createSafeFetch({ resolve: net.resolve, connect: net.connect }) as unknown as SafeFetch;
});
beforeEach(() => {
  net.connects.length = 0;
  net.requests.length = 0;
  net.accepts.length = 0;
  net.unserveAll();
});
afterAll(async () => {
  await net?.close();
});

/** What a rejection is: constructor name and `kind` (as r20-safe-fetch-deadline.test.ts). */
const kindOf = (p: Promise<unknown>) =>
  p.then(
    () => 'resolved',
    (e: unknown) => `${(e as object)?.constructor?.name}:${String((e as { kind?: unknown })?.kind)}`
  );
const messageOf = (p: Promise<unknown>) =>
  p.then(
    () => '',
    (e: unknown) => (e instanceof Error ? e.message : String(e))
  );

const json = (n: number) => {
  const base = JSON.stringify({ pad: '' });
  return Buffer.from(JSON.stringify({ pad: 'x'.repeat(n - base.length) }));
};

describe('R20 maxRedirects', () => {
  test('R20 maxRedirects 0: a redirect fails as the remote failing, after one request, naming the redirect', async () => {
    const remote = await kindOf(safeFetch('https://files.example/missing'));
    net.requests.length = 0;
    const p = safeFetch('https://files.example/to-cdn', { maxRedirects: 0 });
    expect({
      kind: await kindOf(p),
      message: (await messageOf(p)).includes('the server redirected'),
      requests: net.requests.map((r) => r.path),
    }).toEqual({ kind: remote, message: true, requests: ['/to-cdn'] });
  });

  test('R20 maxRedirects 1: one redirect is followed, two are refused; maxRedirects 2 follows two', async () => {
    const outcome = async (max: number, path: string) =>
      (await kindOf(safeFetch(`https://files.example${path}`, { maxRedirects: max }))) === 'resolved'
        ? 'resolved'
        : 'refused';
    expect({
      oneOfOne: await outcome(1, '/hop/0'),
      twoOfOne: await outcome(1, '/hop/1'),
      twoOfTwo: await outcome(2, '/hop/1'),
    }).toEqual({ oneOfOne: 'resolved', twoOfOne: 'refused', twoOfTwo: 'resolved' });
  });
});

describe('R20 maxBytes', () => {
  test('R20 maxBytes 5120: a 5120-byte body is returned whole, a 5121-byte body is refused', async () => {
    net.serve('/exact.json', { status: 200, headers: { 'content-type': 'application/json' }, body: json(5120) });
    net.serve('/over.json', { status: 200, headers: { 'content-type': 'application/json' }, body: json(5121) });
    const exact = await safeFetch('https://files.example/exact.json', { maxBytes: 5120 }).then(
      (r) => r.bytes.length,
      () => 'refused'
    );
    const over = await kindOf(safeFetch('https://files.example/over.json', { maxBytes: 5120 }));
    expect({ exact, over: over === 'resolved' ? 'resolved' : 'refused' }).toEqual({ exact: 5120, over: 'refused' });
  });
});

describe('R20 accept and cacheControl', () => {
  test('R20 accept is sent as the Accept header; Cache-Control comes back as cacheControl; the JSON bytes are returned', async () => {
    const body = json(100);
    net.serve('/doc.json', {
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600' },
      body,
    });
    const res = await safeFetch('https://files.example/doc.json', { accept: 'application/json', maxBytes: 5120 });
    expect({
      accept: net.accepts.map((r) => r.accept),
      cacheControl: res.cacheControl,
      contentType: res.contentType,
      bytes: Buffer.from(res.bytes).equals(body),
    }).toEqual({
      accept: ['application/json'],
      cacheControl: 'public, max-age=600',
      contentType: 'application/json',
      bytes: true,
    });
  });
});

test('R20 timeoutMs bounds a hanging request', async () => {
  const started = performance.now();
  expect(await kindOf(safeFetch('https://files.example/hang', { timeoutMs: 1000 }))).not.toBe('resolved');
  const elapsed = performance.now() - started;
  expect(elapsed).toBeGreaterThanOrEqual(900);
  expect(elapsed).toBeLessThan(3000);
}, 15_000);

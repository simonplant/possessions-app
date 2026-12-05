import { createSafeFetch } from '@/lib/safe-fetch';
import { startFakeNetwork, type FakeNetwork, type Resolve } from '../support/fake-network';

// R20 (plan-w3.md, Safe fetch): the 10 s total timeout includes DNS resolution; an unparseable redirect
// Location is a failed fetch; IPv4-compatible IPv6 (::/96) over a private range is refused like
// IPv4-mapped, as a literal and as a resolved answer.

type SafeFetch = (url: string) => Promise<{ bytes: Uint8Array; contentType: string }>;

let net: FakeNetwork;
let safeFetch: SafeFetch;
beforeAll(async () => {
  net = await startFakeNetwork();
  safeFetch = createSafeFetch({ resolve: net.resolve, connect: net.connect }) as SafeFetch;
});
beforeEach(() => {
  net.connects.length = 0;
  net.requests.length = 0;
  net.dns = { 'files.example': ['93.184.216.34'] };
});
afterAll(async () => {
  await net?.close();
});

const outcome = (p: Promise<unknown>) =>
  p.then(
    () => ({ refused: false }),
    () => ({ refused: true })
  );

test('R20 a resolve that never settles is refused within the 10 s deadline; nothing connected', async () => {
  const never: Resolve = () => new Promise(() => undefined);
  const stuck = createSafeFetch({ resolve: never, connect: net.connect }) as SafeFetch;
  const started = performance.now();
  expect(await outcome(stuck('https://files.example/photo.png'))).toEqual({ refused: true });
  const elapsed = performance.now() - started;
  expect(elapsed).toBeGreaterThanOrEqual(9_000);
  expect(elapsed).toBeLessThan(12_000);
  expect(net.connects).toEqual([]);
}, 20_000);

/** What a rejection is, beyond its message: constructor name and `kind`. */
const kindOf = (p: Promise<unknown>) =>
  p.then(
    () => 'resolved',
    (e: unknown) => `${(e as object)?.constructor?.name}:${String((e as { kind?: unknown })?.kind)}`
  );

// inferred: an unparseable Location is a remote failure (UPSTREAM_ERROR), so it rejects as the same
// kind as a non-2xx answer, unlike a refused URL.
test('R20 a redirect whose Location is unparseable ("https://[") fails after one hop, as the remote failing', async () => {
  const remote = await kindOf(safeFetch('https://files.example/missing'));
  const refused = await kindOf(safeFetch('http://files.example/photo.png'));
  expect(remote).not.toBe(refused);
  net.requests.length = 0;
  net.connects.length = 0;
  expect(await kindOf(safeFetch('https://files.example/to-unparseable'))).toBe(remote);
  expect(net.requests.map((r) => r.path)).toEqual(['/to-unparseable']);
  expect(net.connects).toHaveLength(1);
});

// plan-w3.md, Safe fetch: a redirect to a non-https URL is UPSTREAM_ERROR (rejects as a remote failure);
// a redirect to a private address stays INVALID_INPUT (rejects as a refused URL).
test('R20 a redirect to http fails as the remote failing; a redirect to a private address as refused', async () => {
  net.dns['private.example'] = ['192.168.0.5'];
  const remote = await kindOf(safeFetch('https://files.example/missing'));
  const refused = await kindOf(safeFetch('http://files.example/photo.png'));
  expect(remote).not.toBe(refused);
  expect({
    toHttp: await kindOf(safeFetch('https://files.example/to-http')),
    toPrivate: await kindOf(safeFetch('https://files.example/to-private')),
    toLoopback: await kindOf(safeFetch('https://files.example/to-loopback-literal')),
  }).toEqual({ toHttp: remote, toPrivate: refused, toLoopback: refused });
});

const COMPATIBLE: Array<[string, string]> = [
  ['loopback ::7f00:1 (127.0.0.1)', '::7f00:1'],
  ['private ::a00:1 (10.0.0.1)', '::a00:1'],
  ['private ::c0a8:101 (192.168.1.1)', '::c0a8:101'],
  ['link-local ::a9fe:a9fe (169.254.169.254)', '::a9fe:a9fe'],
];

test.each(COMPATIBLE)('R20 IPv4-compatible %s as a URL literal is refused', async (_l, addr) => {
  expect(await outcome(safeFetch(`https://[${addr}]/photo.png`))).toEqual({ refused: true });
  expect(net.connects).toEqual([]);
});

test.each(COMPATIBLE)('R20 an AAAA answer of IPv4-compatible %s is refused', async (_l, addr) => {
  net.dns['compat.example'] = [addr];
  expect(await outcome(safeFetch('https://compat.example/photo.png'))).toEqual({ refused: true });
  expect(net.connects).toEqual([]);
});

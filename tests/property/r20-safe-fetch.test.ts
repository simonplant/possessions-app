import fc from 'fast-check';
import { createSafeFetch } from '@/lib/safe-fetch';
import { BODY_MARKER, PNG, startFakeNetwork, type FakeNetwork } from '../support/fake-network';

// R20: createSafeFetch({ resolve, connect }) with the network boundary faked (tests/support/fake-network.ts).
// https only; every resolved address checked against the blocked ranges; the connection pinned to the
// checked address with SNI and certificate verification for the hostname; every redirect hop re-checked
// (≤ 3); 10 MB cap; 10 s timeout. A refused URL never reaches connect.

// inferred: createSafeFetch returns a function `(url: string) => Promise<{ bytes, contentType }>` that
// rejects on refusal.
type SafeFetch = (url: string) => Promise<{ bytes: Uint8Array; contentType: string }>;

let net: FakeNetwork;
let safeFetch: SafeFetch;
beforeAll(async () => {
  net = await startFakeNetwork();
  safeFetch = createSafeFetch({ resolve: net.resolve, connect: net.connect }) as SafeFetch;
});
beforeEach(() => {
  net.connects.length = 0;
  net.dns = {
    'files.example': ['93.184.216.34'],
    'cdn.example': ['2606:4700::1111'],
    'other.example': ['8.8.8.8'],
  };
});
afterAll(async () => {
  await net?.close();
});

/** Settles `p` and reports whether it was refused, with the error message. */
const outcome = (p: Promise<unknown>) =>
  p.then(
    () => ({ refused: false, message: '' }),
    (e: unknown) => ({ refused: true, message: e instanceof Error ? e.message : String(e) })
  );

describe('R20 allowed fetches are pinned to the checked address', () => {
  test('R20 a public https URL returns the bytes and content type, connected to the resolved address with SNI', async () => {
    const res = await safeFetch('https://files.example/photo.png');
    expect(Buffer.from(res.bytes).equals(PNG)).toBe(true);
    expect(res.contentType).toMatch(/^image\/png/);
    expect(net.connects).toEqual([{ host: '93.184.216.34', servername: 'files.example' }]);
  });

  test('R20 a redirect to another public host: each hop pinned to its own checked address', async () => {
    const res = await safeFetch('https://files.example/to-cdn');
    expect(Buffer.from(res.bytes).equals(PNG)).toBe(true);
    expect(net.connects).toEqual([
      { host: '93.184.216.34', servername: 'files.example' },
      { host: '2606:4700::1111', servername: 'cdn.example' },
    ]);
  });

  test('R20 three redirects are followed', async () => {
    const res = await safeFetch('https://files.example/hop/2');
    expect(Buffer.from(res.bytes).equals(PNG)).toBe(true);
    expect(net.connects).toHaveLength(4);
  });
});

const BLOCKED_LITERALS: Array<[string, string]> = [
  ['127/8', '127.0.0.1'],
  ['127/8 high', '127.255.255.254'],
  ['10/8', '10.1.2.3'],
  ['172.16/12 low', '172.16.0.1'],
  ['172.16/12 high', '172.31.255.254'],
  ['192.168/16', '192.168.1.1'],
  ['169.254/16', '169.254.169.254'],
  ['unspecified v4', '0.0.0.0'],
  ['multicast v4', '224.0.0.1'],
  ['::1', '[::1]'],
  ['fc00::/7 (fc)', '[fc00::1]'],
  ['fc00::/7 (fd)', '[fd12:3456::1]'],
  ['fe80::/10', '[fe80::1]'],
  ['unspecified v6', '[::]'],
  ['multicast v6', '[ff02::1]'],
  ['IPv4-mapped loopback', '[::ffff:127.0.0.1]'],
  ['IPv4-mapped private', '[::ffff:10.0.0.1]'],
  ['IPv4-mapped link-local', '[::ffff:169.254.169.254]'],
];

describe('R20 refused before any connection', () => {
  test.each([
    ['http', 'http://files.example/photo.png'],
    ['ftp', 'ftp://files.example/photo.png'],
    ['data', 'data:image/png;base64,iVBORw0KGgo='],
    ['not a URL', 'files.example/photo.png'],
  ])('R20 scheme: %s is refused', async (_l, url) => {
    expect(await outcome(safeFetch(url))).toMatchObject({ refused: true });
    expect(net.connects).toEqual([]);
  });

  test.each(BLOCKED_LITERALS)('R20 literal %s (%s) is refused', async (_range, host) => {
    expect(await outcome(safeFetch(`https://${host}/photo.png`))).toMatchObject({ refused: true });
    expect(net.connects).toEqual([]);
  });

  test.each(BLOCKED_LITERALS)(
    'R20 a name resolving into %s (%s) is refused',
    async (_range, host) => {
      net.dns['inside.example'] = [host.replace(/^\[|\]$/g, '')];
      expect(await outcome(safeFetch('https://inside.example/photo.png'))).toMatchObject({
        refused: true,
      });
      expect(net.connects).toEqual([]);
    }
  );

  test.each([
    ['public first, private second', ['93.184.216.34', '10.0.0.1']],
    ['private first, public second', ['192.168.0.9', '93.184.216.34']],
    ['public v4 and loopback v6', ['93.184.216.34', '::1']],
  ])('R20 mixed answers (%s) are refused', async (_l, addrs) => {
    net.dns['mixed.example'] = addrs;
    expect(await outcome(safeFetch('https://mixed.example/photo.png'))).toMatchObject({
      refused: true,
    });
    expect(net.connects).toEqual([]);
  });

  test('R20 a name that does not resolve is refused', async () => {
    expect(await outcome(safeFetch('https://nowhere.example/photo.png'))).toMatchObject({
      refused: true,
    });
    expect(net.connects).toEqual([]);
  });
});

describe('R20 refused after connecting', () => {
  test('R20 a redirect to a name resolving to a private address is refused; that address is never connected', async () => {
    net.dns['private.example'] = ['192.168.0.5'];
    expect(await outcome(safeFetch('https://files.example/to-private'))).toMatchObject({
      refused: true,
    });
    expect(net.connects.map((c) => c.host)).toEqual(['93.184.216.34']);
  });

  test('R20 a redirect to a loopback literal is refused', async () => {
    expect(await outcome(safeFetch('https://files.example/to-loopback-literal'))).toMatchObject({
      refused: true,
    });
    expect(net.connects.map((c) => c.host)).toEqual(['93.184.216.34']);
  });

  test('R20 a redirect to http is refused', async () => {
    expect(await outcome(safeFetch('https://files.example/to-http'))).toMatchObject({
      refused: true,
    });
    expect(net.connects).toHaveLength(1);
  });

  test('R20 a fourth redirect is refused', async () => {
    // inferred: "≤ 3 redirects" refuses the fourth rather than returning the redirect response.
    expect(await outcome(safeFetch('https://files.example/hop/3'))).toMatchObject({
      refused: true,
    });
  });

  test('R20 a certificate that does not name the host is refused', async () => {
    expect(await outcome(safeFetch('https://other.example/photo.png'))).toMatchObject({
      refused: true,
    });
  });

  test('R20 a body over 10 MB is refused, and the message holds none of the body', async () => {
    const o = await outcome(safeFetch('https://files.example/big'));
    expect(o.refused).toBe(true);
    expect(o.message).not.toContain(BODY_MARKER);
  });

  // inferred: a non-2xx, non-redirect answer is a failed fetch.
  test('R20 a non-2xx response is refused without its body in the message', async () => {
    const o = await outcome(safeFetch('https://files.example/missing'));
    expect(o.refused).toBe(true);
    expect(o.message).not.toContain(BODY_MARKER);
  });

  test('R20 a server that never answers is refused within the 10 s timeout', async () => {
    const started = performance.now();
    expect(await outcome(safeFetch('https://files.example/hang'))).toMatchObject({ refused: true });
    const elapsed = performance.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(9_000);
    expect(elapsed).toBeLessThan(12_000);
  }, 20_000);
});

describe('R20 property: any address in a blocked range is refused, as a literal and by name', () => {
  const octet = fc.integer({ min: 0, max: 255 });
  const hextet = fc.integer({ min: 0, max: 0xffff }).map((n) => n.toString(16));
  const v4 = (a: fc.Arbitrary<number>, b: fc.Arbitrary<number>) =>
    fc.tuple(a, b, octet, octet).map((xs) => xs.join('.'));
  const v6 = (first: fc.Arbitrary<number>) =>
    fc
      .tuple(first, fc.array(hextet, { minLength: 7, maxLength: 7 }))
      .map(([f, rest]) => [f.toString(16), ...rest].join(':'));
  const blocked = fc.oneof(
    v4(fc.constant(10), octet),
    v4(fc.constant(127), octet),
    v4(fc.constant(172), fc.integer({ min: 16, max: 31 })),
    v4(fc.constant(192), fc.constant(168)),
    v4(fc.constant(169), fc.constant(254)),
    v6(fc.integer({ min: 0xfc00, max: 0xfdff })),
    v6(fc.integer({ min: 0xfe80, max: 0xfebf }))
  );

  test('R20 random blocked addresses never reach connect', async () => {
    await fc.assert(
      fc.asyncProperty(blocked, async (addr) => {
        net.connects.length = 0;
        const literal = addr.includes(':') ? `[${addr}]` : addr;
        const a = await outcome(safeFetch(`https://${literal}/photo.png`));
        net.dns['random.example'] = [addr];
        const b = await outcome(safeFetch('https://random.example/photo.png'));
        expect({
          addr,
          literal: a.refused,
          byName: b.refused,
          connects: net.connects.length,
        }).toEqual({
          addr,
          literal: true,
          byName: true,
          connects: 0,
        });
      }),
      { seed: 2020, numRuns: 100 }
    );
  });
});

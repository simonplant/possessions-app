import { createSafeFetch } from '@/lib/safe-fetch';
import {
  BODY_MARKER,
  MAX_BYTES,
  PNG,
  PUBLIC_IP,
  UNTRUSTED_HOST,
  startFakeNetwork,
  type FakeNetwork,
} from '../support/fake-network';

// R20 boundaries of createSafeFetch({ resolve, connect }) (plan-w3.md, Safe fetch), the network
// boundary faked as in r20-safe-fetch.test.ts: what goes out on the wire, the 10 MB cap at its edge by
// content-length and by streamed length, 2xx at its edge, a body dying mid-stream, an untrusted chain,
// DNS answering nothing, and a timeout that leaves no connection behind.

type SafeFetch = (url: string) => Promise<{ bytes: Uint8Array; contentType: string }>;

let net: FakeNetwork;
let safeFetch: SafeFetch;
beforeAll(async () => {
  net = await startFakeNetwork();
  safeFetch = createSafeFetch({ resolve: net.resolve, connect: net.connect }) as SafeFetch;
});
beforeEach(() => {
  net.connects.length = 0;
  net.resolves.length = 0;
  net.requests.length = 0;
  net.dns = {
    'files.example': [PUBLIC_IP],
    [UNTRUSTED_HOST]: [PUBLIC_IP],
  };
});
afterAll(async () => {
  await net?.close();
});

const outcome = (p: Promise<{ bytes: Uint8Array }>) =>
  p.then(
    (r) => ({ refused: false, message: '', length: r.bytes.length }),
    (e: unknown) => ({
      refused: true,
      message: e instanceof Error ? e.message : String(e),
      length: -1,
    })
  );

describe('R20 the outgoing request', () => {
  test('R20 a GET to the path, Host and SNI the URL hostname, no credentials', async () => {
    await safeFetch('https://files.example/photo.png?size=1');
    expect(net.requests).toEqual([
      {
        method: 'GET',
        path: '/photo.png',
        // inferred: the default https port is left out of Host.
        host: 'files.example',
        sni: 'files.example',
        authorization: undefined,
        cookie: undefined,
      },
    ]);
  });

  // inferred: userinfo in a caller-supplied URL is never sent as credentials (refusing the URL also
  // satisfies this).
  test('R20 a URL with userinfo sends no Authorization', async () => {
    await outcome(safeFetch('https://user:secret@files.example/photo.png'));
    for (const r of net.requests) expect(r.authorization).toBeUndefined();
  });

  test('R20 an IP-literal URL is not resolved; the connection goes to the literal', async () => {
    const res = await outcome(safeFetch(`https://${PUBLIC_IP}/photo.png`));
    expect(net.resolves).toEqual([]);
    expect(net.connects.map((c) => c.host)).toEqual([PUBLIC_IP]);
    expect(res).toEqual({ refused: false, message: '', length: PNG.length });
  });

  test('R20 a name is resolved once and the connection pinned to its answer', async () => {
    await safeFetch('https://files.example/photo.png');
    expect(net.resolves).toEqual(['files.example']);
    expect(net.connects).toEqual([{ host: PUBLIC_IP, servername: 'files.example' }]);
  });
});

describe('R20 refused', () => {
  test('R20 DNS answering no addresses is refused; nothing connects', async () => {
    net.dns['empty.example'] = [];
    expect(await outcome(safeFetch('https://empty.example/photo.png'))).toMatchObject({
      refused: true,
    });
    expect(net.connects).toEqual([]);
  });

  // A resolver answer that is not an IP address cannot be range-checked, so it is refused.
  test.each([['not-an-ip'], ['files.example'], ['']])(
    'R20 a resolver answer %p that is not an IP address is refused; nothing connects',
    async (answer) => {
      net.dns['odd.example'] = [answer];
      expect(await outcome(safeFetch('https://odd.example/photo.png'))).toMatchObject({
        refused: true,
      });
      expect(net.connects).toEqual([]);
    }
  );

  // A host the certificate names: were the answer passed to connect, the fetch would return the PNG.
  test('R20 a certificate-named host whose resolver answer is not an IP address is refused; nothing connects', async () => {
    net.dns['files.example'] = ['not-an-ip'];
    expect(await outcome(safeFetch('https://files.example/photo.png'))).toMatchObject({
      refused: true,
    });
    expect({ connects: net.connects, requests: net.requests }).toEqual({
      connects: [],
      requests: [],
    });
  });

  // inferred: like a private address among public ones (plan: refuse if any address fails), a non-IP
  // answer anywhere in the list refuses the URL.
  test('R20 one non-IP answer among public ones refuses the URL; nothing connects', async () => {
    net.dns['odd.example'] = [PUBLIC_IP, 'not-an-ip'];
    expect(await outcome(safeFetch('https://odd.example/photo.png'))).toMatchObject({
      refused: true,
    });
    expect(net.connects).toEqual([]);
  });

  test('R20 a certificate chain the client does not trust is refused; no request is sent', async () => {
    expect(await outcome(safeFetch(`https://${UNTRUSTED_HOST}/photo.png`))).toMatchObject({
      refused: true,
    });
    expect(net.connects).toHaveLength(1);
    expect(net.requests).toEqual([]);
  });

  test('R20 a body that dies mid-stream is refused without its bytes in the message', async () => {
    const o = await outcome(safeFetch('https://files.example/abort-mid'));
    expect(o.refused).toBe(true);
    expect(o.message).not.toContain(BODY_MARKER);
  });
});

describe('R20 status', () => {
  // inferred: every 2xx is a success; only redirects are followed.
  test('R20 299 is a success', async () => {
    const o = await outcome(safeFetch('https://files.example/status/299'));
    expect(o).toMatchObject({ refused: false });
  });

  test.each([300, 304, 400, 404, 500, 503])(
    'R20 %i without a Location is refused, without the body in the message',
    async (code) => {
      const o = await outcome(safeFetch(`https://files.example/status/${code}`));
      expect({ code, refused: o.refused, leaks: o.message.includes(BODY_MARKER) }).toEqual({
        code,
        refused: true,
        leaks: false,
      });
    }
  );
});

describe('R20 10 MB cap at its edge', () => {
  test('R20 exactly 10 MB with content-length is accepted whole', async () => {
    expect(await outcome(safeFetch('https://files.example/exact-length'))).toMatchObject({
      refused: false,
      length: MAX_BYTES,
    });
  });

  test('R20 10 MB + 1 with content-length is refused', async () => {
    const o = await outcome(safeFetch('https://files.example/over-length'));
    expect(o.refused).toBe(true);
  });

  test('R20 exactly 10 MB streamed without content-length is accepted whole', async () => {
    expect(await outcome(safeFetch('https://files.example/exact-stream'))).toMatchObject({
      refused: false,
      length: MAX_BYTES,
    });
  });

  test('R20 10 MB + 1 streamed without content-length is refused', async () => {
    const o = await outcome(safeFetch('https://files.example/over-stream'));
    expect(o.refused).toBe(true);
  });
});

describe('R20 timeout', () => {
  test('R20 a server that never answers is refused at the timeout, and the connection is torn down', async () => {
    const started = performance.now();
    const o = await outcome(safeFetch('https://files.example/hang'));
    const elapsed = performance.now() - started;
    expect(o.refused).toBe(true);
    expect(elapsed).toBeGreaterThanOrEqual(9_000);
    expect(elapsed).toBeLessThan(12_000);
    // The client side closed its socket: the server sees the close without being told to.
    const closed = await Promise.race([
      net.hangClosed().then(() => true),
      new Promise<boolean>((r) => setTimeout(() => r(false), 2_000).unref()),
    ]);
    expect(closed).toBe(true);
  }, 20_000);
});

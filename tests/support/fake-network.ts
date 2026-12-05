import https from 'node:https';
import tls from 'node:tls';
import type { AddressInfo } from 'node:net';
import { generate } from 'selfsigned';

/**
 * The network boundary for createSafeFetch (plan-w3.md, Safe fetch): a fake `resolve` (hostname →
 * chosen addresses) and a fake `connect` that hands every TLS connection to one local HTTPS server whose
 * self-signed certificate is trusted, recording the address safe-fetch asked for. The certificate names
 * files.example, cdn.example and private.example; any other hostname fails verification.
 */
// inferred: resolve(hostname) → Promise<{ address, family }[]> (dns.lookup with `all: true`);
// connect(options) → tls.TLSSocket (tls.connect's options form, `host` = the checked address).
export type ResolvedAddress = { address: string; family: number };
export type Resolve = (hostname: string) => Promise<ResolvedAddress[]>;
export type Connect = (options: tls.ConnectionOptions) => tls.TLSSocket;

export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);
export const BODY_MARKER = 'RESPONSE-BODY-MUST-NOT-LEAK';
export const MAX_BYTES = 10 * 1024 * 1024;

/** Public addresses the fake DNS hands out. */
export const DNS: Record<string, string[]> = {
  'files.example': ['93.184.216.34'],
  'cdn.example': ['2606:4700::1111'],
  'other.example': ['8.8.8.8'],
};

export type FakeNetwork = {
  resolve: Resolve;
  connect: Connect;
  /** Addresses (and SNI) safe-fetch connected to, in order. */
  connects: Array<{ host?: string; servername?: string }>;
  /** Overrides or extends DNS for one test. */
  dns: Record<string, string[]>;
  close(): Promise<void>;
};

const isIp = (h: string) => /^[\d.]+$/.test(h) || h.includes(':');

export async function startFakeNetwork(): Promise<FakeNetwork> {
  const pems = await generate([{ name: 'commonName', value: 'files.example' }], {
    keyType: 'ec',
    algorithm: 'sha256',
    extensions: [
      { name: 'basicConstraints', cA: true },
      { name: 'keyUsage', digitalSignature: true, keyCertSign: true },
      { name: 'extKeyUsage', serverAuth: true },
      {
        name: 'subjectAltName',
        altNames: ['files.example', 'cdn.example', 'private.example'].map((value) => ({
          type: 2 as const,
          value,
        })),
      },
    ],
  });

  const hanging: Array<() => void> = [];
  const server = https.createServer({ key: pems.private, cert: pems.cert }, (req, res) => {
    const path = (req.url ?? '').split('?')[0];
    const redirect = (to: string) => {
      res.writeHead(302, { location: to });
      res.end();
    };
    const hop = /^\/hop\/(\d+)$/.exec(path);
    if (path === '/photo.png') {
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': PNG.length });
      return res.end(PNG);
    }
    if (hop) {
      const n = Number(hop[1]);
      return n > 0
        ? redirect(`https://files.example/hop/${n - 1}`)
        : redirect('https://files.example/photo.png');
    }
    if (path === '/to-private') return redirect('https://private.example/photo.png');
    if (path === '/to-loopback-literal') return redirect('https://127.0.0.1/photo.png');
    if (path === '/to-cdn') return redirect('https://cdn.example/photo.png');
    if (path === '/to-http') return redirect('http://files.example/photo.png');
    if (path === '/big') {
      res.writeHead(200, { 'content-type': 'image/png' });
      res.write(PNG);
      const chunk = Buffer.alloc(64 * 1024, BODY_MARKER);
      let sent = PNG.length;
      const pump = () => {
        while (sent <= MAX_BYTES + chunk.length) {
          sent += chunk.length;
          if (!res.write(chunk)) return void res.once('drain', pump);
        }
        res.end();
      };
      return pump();
    }
    if (path === '/hang') {
      hanging.push(() => res.destroy());
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end(BODY_MARKER);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;

  const net: FakeNetwork = {
    connects: [],
    dns: { ...DNS },
    resolve: async (hostname) => {
      const h = hostname.replace(/^\[|\]$/g, '');
      if (isIp(h)) return [{ address: h, family: h.includes(':') ? 6 : 4 }];
      const addrs = net.dns[h];
      if (!addrs)
        throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${h}`), { code: 'ENOTFOUND' });
      return addrs.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
    },
    connect: (options) => {
      net.connects.push({ host: options.host, servername: options.servername });
      return tls.connect({ ...options, host: '127.0.0.1', port, ca: [pems.cert] });
    },
    close: async () => {
      hanging.forEach((f) => f());
      server.closeAllConnections();
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
  return net;
}

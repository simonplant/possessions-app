import type http from 'node:http';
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

/** An address the certificate also names as an IP SAN, for IP-literal URLs. */
export const PUBLIC_IP = '93.184.216.34';
/** Named by the certificate, but connections to it are not given the test CA: an untrusted chain. */
export const UNTRUSTED_HOST = 'untrusted.example';

/** What the server saw, per request. */
export type SeenRequest = {
  method?: string;
  path: string;
  host?: string;
  sni?: string;
  authorization?: string;
  cookie?: string;
};

/** One response of the per-test route table (plan-w4.md, Safe fetch). */
export type ServedRoute = { status: number; headers?: Record<string, string>; body: string | Buffer };

export type FakeNetwork = {
  resolve: Resolve;
  connect: Connect;
  /** Addresses (and SNI) safe-fetch connected to, in order. */
  connects: Array<{ host?: string; servername?: string }>;
  /** Hostnames resolve was asked for, in order. */
  resolves: string[];
  /** Requests the server received, in order. */
  requests: SeenRequest[];
  /** The Accept header of each request received, in order. */
  accepts: Array<{ path: string; accept?: string }>;
  /** Overrides or extends DNS for one test. */
  dns: Record<string, string[]>;
  /** Resolves when the server-side socket of the latest /hang request closes. */
  hangClosed(): Promise<void>;
  /** Serves `route` at `path` on every host until `unserveAll()`; checked before the fixed routes. */
  serve(path: string, route: ServedRoute): void;
  unserveAll(): void;
  close(): Promise<void>;
};

const verifyAs = (host: string | undefined) => (_h: string, cert: tls.PeerCertificate) =>
  tls.checkServerIdentity(host ?? '', cert);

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
        altNames: [
          ...['files.example', 'cdn.example', 'private.example', UNTRUSTED_HOST].map((value) => ({
            type: 2 as const,
            value,
          })),
          { type: 7 as const, ip: PUBLIC_IP },
        ],
      },
    ],
  });

  const hanging: Array<() => void> = [];
  const routes = new Map<string, ServedRoute>();
  const accepts: Array<{ path: string; accept?: string }> = [];
  const requests: SeenRequest[] = [];
  let hangClosed: Promise<void> = Promise.resolve();
  /** A PNG signature followed by zeros: `n` bytes in total. */
  const pngOfLength = (n: number) => {
    const b = Buffer.alloc(n);
    PNG.copy(b);
    return b;
  };
  /** Streams `n` bytes with no content-length (chunked). */
  const stream = (res: http.ServerResponse, n: number) => {
    res.writeHead(200, { 'content-type': 'image/png' });
    const body = pngOfLength(n);
    let off = 0;
    const pump = () => {
      while (off < n) {
        const chunk = body.subarray(off, off + 64 * 1024);
        off += chunk.length;
        if (!res.write(chunk)) return void res.once('drain', pump);
      }
      res.end();
    };
    pump();
  };
  const server = https.createServer({ key: pems.private, cert: pems.cert }, (req, res) => {
    const path = (req.url ?? '').split('?')[0];
    requests.push({
      method: req.method,
      path,
      host: req.headers.host,
      sni: (req.socket as tls.TLSSocket).servername || undefined,
      authorization: req.headers.authorization,
      cookie: req.headers.cookie,
    });
    accepts.push({ path, accept: req.headers.accept });
    const served = routes.get(path);
    if (served) {
      res.writeHead(served.status, served.headers ?? {});
      return res.end(served.body);
    }
    const status = /^\/status\/(\d+)$/.exec(path);
    if (status) {
      res.writeHead(Number(status[1]), { 'content-type': 'image/png' });
      return res.end(Buffer.concat([PNG, Buffer.from(BODY_MARKER)]));
    }
    if (path === '/exact-length' || path === '/over-length') {
      const body = pngOfLength(MAX_BYTES + (path === '/over-length' ? 1 : 0));
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': body.length });
      return res.end(body);
    }
    if (path === '/exact-stream') return stream(res, MAX_BYTES);
    if (path === '/over-stream') return stream(res, MAX_BYTES + 1);
    if (path === '/abort-mid') {
      // Declares more than it sends, then drops the connection.
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': 1_000_000 });
      res.write(Buffer.concat([PNG, Buffer.alloc(4096, BODY_MARKER)]));
      return void setTimeout(() => req.socket.destroy(), 50);
    }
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
    if (path === '/to-unparseable') return redirect('https://[');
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
      const socket = req.socket;
      hangClosed = new Promise((r) => socket.once('close', () => r()));
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end(BODY_MARKER);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;

  const net: FakeNetwork = {
    connects: [],
    resolves: [],
    requests,
    accepts,
    dns: { ...DNS },
    hangClosed: () => hangClosed,
    serve: (path, route) => void routes.set(path, route),
    unserveAll: () => routes.clear(),
    resolve: async (hostname) => {
      net.resolves.push(hostname);
      const h = hostname.replace(/^\[|\]$/g, '');
      if (isIp(h)) return [{ address: h, family: h.includes(':') ? 6 : 4 }];
      const addrs = net.dns[h];
      if (!addrs)
        throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${h}`), { code: 'ENOTFOUND' });
      return addrs.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
    },
    connect: (options) => {
      net.connects.push({ host: options.host, servername: options.servername });
      const trusted = options.servername !== UNTRUSTED_HOST;
      // Without SNI (an IP literal), Node verifies the certificate against `host`; keep that the
      // address safe-fetch asked for, not the loopback the fake redirects to.
      const identity = options.servername ? {} : { checkServerIdentity: verifyAs(options.host) };
      return tls.connect({
        ...identity,
        ...options,
        host: '127.0.0.1',
        port,
        ...(trusted ? { ca: [pems.cert] } : {}),
      });
    },
    close: async () => {
      hanging.forEach((f) => f());
      server.closeAllConnections();
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
  return net;
}

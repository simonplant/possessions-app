import { promises as dns } from 'node:dns';
import https from 'node:https';
import tls from 'node:tls';
import ipaddr from 'ipaddr.js';
import { MAX_FILE_BYTES } from '@/lib/upload-limits';

/**
 * R20: fetch a caller-supplied URL without reaching private networks. Every hop: https only;
 * resolve; refuse unless every address is public unicast; connect to the first checked address
 * with SNI and certificate verification for the hostname. By default at most 3 redirects, 10 s in
 * total, MAX_FILE_BYTES of body, `Accept: *\/*`; each is an option. Errors name the reason, never the
 * response body.
 */

export type ResolvedAddress = { address: string; family: number };
export type SafeFetchDeps = {
  resolve: (hostname: string) => Promise<ResolvedAddress[]>;
  connect: (options: tls.ConnectionOptions) => tls.TLSSocket;
};
export type SafeFetchOptions = {
  maxBytes?: number;
  /** 0: any redirect fails as the remote failing. */
  maxRedirects?: number;
  timeoutMs?: number;
  accept?: string;
};
export type Fetched = {
  bytes: Uint8Array;
  contentType: string;
  /** The final response's Cache-Control, or null. */
  cacheControl: string | null;
  status: number;
};
export type SafeFetch = (url: string, opts?: SafeFetchOptions) => Promise<Fetched>;

/** `refused`: the URL is not allowed (INVALID_INPUT). `failed`: the remote end failed (UPSTREAM_ERROR). */
export class FetchRefused extends Error {
  constructor(
    readonly kind: 'refused' | 'failed',
    message: string
  ) {
    super(message);
    this.name = 'FetchRefused';
  }
}

export const MAX_REDIRECTS = 3;
export const TIMEOUT_MS = 10_000;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

const tooSlow = (timeoutMs: number) =>
  new FetchRefused('failed', `no complete answer within ${timeoutMs / 1000} s`);

/** True only for a public unicast address; IPv4-mapped and IPv4-compatible (::/96) IPv6 are judged as their IPv4 address. */
export function isPublicAddress(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  let ip = ipaddr.parse(address);
  if (ip instanceof ipaddr.IPv6 && ip.parts.slice(0, 6).every((p) => p === 0)) {
    ip = new ipaddr.IPv4(ip.toByteArray().slice(12));
  } else if (ip instanceof ipaddr.IPv6 && ip.isIPv4MappedAddress()) ip = ip.toIPv4Address();
  return ip.range() === 'unicast';
}

type Limits = Required<SafeFetchOptions> & { deadline: number };

/** `p`, or a `failed` refusal once the deadline passes. */
function beforeDeadline<T>(p: Promise<T>, limits: Limits): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(tooSlow(limits.timeoutMs)),
      Math.max(0, limits.deadline - Date.now())
    );
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

function parseHttps(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchRefused('refused', 'is not an absolute URL');
  }
  if (url.protocol !== 'https:') throw new FetchRefused('refused', 'must use https');
  return url;
}

export function createSafeFetch(deps: SafeFetchDeps): SafeFetch {
  async function addressFor(host: string, limits: Limits): Promise<string> {
    let addresses: string[];
    if (ipaddr.isValid(host)) {
      addresses = [host];
    } else {
      const resolved = deps.resolve(host).catch(() => {
        throw new FetchRefused('failed', 'the host name does not resolve');
      });
      addresses = (await beforeDeadline(resolved, limits)).map((a) => a.address);
    }
    if (addresses.length === 0) throw new FetchRefused('failed', 'the host name does not resolve');
    if (!addresses.every(isPublicAddress)) {
      throw new FetchRefused('refused', 'resolves to a private, loopback or reserved address');
    }
    return addresses[0];
  }

  type Hop = { kind: 'redirect'; location: string } | { kind: 'body'; fetched: Fetched };

  /** One GET. A settled promise ignores later resolve/reject, so `finish` may run more than once. */
  function get(url: URL, hostname: string, address: string, limits: Limits): Promise<Hop> {
    const { maxBytes } = limits;
    const port = url.port ? Number(url.port) : 443;
    return new Promise<Hop>((resolve, reject) => {
      const finish = (err: FetchRefused | null, hop?: Hop) => {
        clearTimeout(timer);
        if (err) {
          req.destroy();
          reject(err);
        } else resolve(hop as Hop);
      };
      const req = https.request({
        host: hostname,
        port,
        path: `${url.pathname}${url.search}`,
        headers: { host: url.host, accept: limits.accept, 'user-agent': 'possessions-fetch' },
        createConnection: () =>
          deps.connect({
            host: address,
            port,
            servername: ipaddr.isValid(hostname) ? undefined : hostname,
            rejectUnauthorized: true,
            ALPNProtocols: ['http/1.1'],
          }),
      });
      const timer = setTimeout(
        () => finish(tooSlow(limits.timeoutMs)),
        Math.max(0, limits.deadline - Date.now())
      );
      req.on('error', (e: NodeJS.ErrnoException) =>
        finish(
          new FetchRefused(
            'failed',
            /CERT|SSL|TLS|altname/i.test(`${e.code} ${e.message}`)
              ? 'the server certificate is not valid for the host'
              : 'the connection failed'
          )
        )
      );
      req.on('response', (res) => {
        const status = res.statusCode ?? 0;
        if (REDIRECTS.has(status) && typeof res.headers.location === 'string') {
          res.resume();
          return finish(null, { kind: 'redirect', location: res.headers.location });
        }
        if (status < 200 || status > 299) {
          res.resume();
          return finish(new FetchRefused('failed', `the server answered HTTP ${status}`));
        }
        const tooBig = () => new FetchRefused('refused', `the file is over ${maxBytes} bytes`);
        if (Number(res.headers['content-length']) > maxBytes) return finish(tooBig());
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (c: Buffer) => {
          size += c.length;
          if (size > maxBytes) return finish(tooBig());
          chunks.push(c);
        });
        res.on('end', () =>
          finish(null, {
            kind: 'body',
            fetched: {
              bytes: new Uint8Array(Buffer.concat(chunks)),
              contentType: String(res.headers['content-type'] ?? 'application/octet-stream'),
              cacheControl: res.headers['cache-control'] ?? null,
              status,
            },
          })
        );
        res.on('error', () => finish(new FetchRefused('failed', 'the download was interrupted')));
      });
      req.end();
    });
  }

  return async function safeFetch(raw: string, opts: SafeFetchOptions = {}): Promise<Fetched> {
    const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;
    const limits: Limits = {
      maxBytes: opts.maxBytes ?? MAX_FILE_BYTES,
      maxRedirects: opts.maxRedirects ?? MAX_REDIRECTS,
      timeoutMs,
      accept: opts.accept ?? '*/*',
      deadline: Date.now() + timeoutMs,
    };
    let url = parseHttps(raw);
    for (let redirects = 0; ; redirects++) {
      const hostname = url.hostname.replace(/^\[|\]$/g, '');
      const hop = await get(url, hostname, await addressFor(hostname, limits), limits);
      if (hop.kind === 'body') return hop.fetched;
      if (limits.maxRedirects === 0) throw new FetchRefused('failed', 'the server redirected');
      if (redirects >= limits.maxRedirects) {
        throw new FetchRefused('refused', `more than ${limits.maxRedirects} redirects`);
      }
      let next: URL;
      try {
        next = new URL(hop.location, url);
      } catch {
        throw new FetchRefused('failed', 'the server redirected to an unparseable Location');
      }
      if (next.protocol !== 'https:') {
        throw new FetchRefused('failed', 'the server redirected to a non-https URL');
      }
      url = next;
    }
  };
}

/** The production instance: system DNS (every address, resolver order), real TLS. */
export const safeFetch: SafeFetch = createSafeFetch({
  resolve: (hostname) => dns.lookup(hostname, { all: true }),
  connect: (options) => tls.connect(options),
});

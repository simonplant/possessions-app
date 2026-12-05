import dns from 'node:dns';
import tls from 'node:tls';
import { InprocAgent, boot } from '../../support/inproc-mcp';
import { PNG_B64, allHistory, type ItemDetail, type ItemOut } from '../../support/mcp';
import { startFakeNetwork, type FakeNetwork } from '../../support/fake-network';

// attach_file `url` through MCP over the default safe-fetch instance (plan-w3.md, Safe fetch: dns.lookup
// and tls.connect). The two Node calls are the network boundary: dns.lookup answers from the fake DNS
// and tls.connect reaches the fake HTTPS server, so the real route, tool, fetcher and domain run.
// Errors (plan-w3.md): the remote failing → UPSTREAM_ERROR; a refused input → INVALID_INPUT.

let net: FakeNetwork;
let agent: InprocAgent;
let itemId: string;

type LookupCb = (err: Error | null, address?: unknown, family?: number) => void;
const lookupVia = async (hostname: string, opts: unknown) => {
  const all = typeof opts === 'object' && opts !== null && (opts as { all?: boolean }).all;
  const answers = await net.resolve(hostname);
  return all ? answers : answers[0];
};

beforeAll(async () => {
  net = await startFakeNetwork();
  jest
    .spyOn(dns.promises, 'lookup')
    .mockImplementation(((h: string, o?: unknown) =>
      lookupVia(h, o)) as unknown as typeof dns.promises.lookup);
  jest.spyOn(dns, 'lookup').mockImplementation(((h: string, o: unknown, cb?: LookupCb) => {
    const done = (typeof o === 'function' ? o : cb) as LookupCb;
    lookupVia(h, typeof o === 'function' ? {} : o).then(
      (r) =>
        Array.isArray(r)
          ? done(null, r)
          : done(null, (r as { address: string }).address, (r as { family: number }).family),
      (e: Error) => done(e)
    );
  }) as unknown as typeof dns.lookup);
  // The fake's own connect calls tls.connect to reach its server: that inner call goes through.
  const realConnect = tls.connect.bind(tls) as (...args: unknown[]) => tls.TLSSocket;
  let inner = false;
  jest.spyOn(tls, 'connect').mockImplementation(((...args: unknown[]) => {
    if (inner) return realConnect(...args);
    inner = true;
    try {
      return net.connect(args[0] as tls.ConnectionOptions);
    } finally {
      inner = false;
    }
  }) as unknown as typeof tls.connect);

  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  agent = await InprocAgent.connect();
  itemId = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Fetched' }] }))
    .items[0].id;
});
beforeEach(() => {
  net.requests.length = 0;
  net.connects.length = 0;
});
afterAll(async () => {
  await agent?.close();
  await net?.close();
  jest.restoreAllMocks();
});

const files = async () => {
  const item = await agent.ok<ItemDetail>('get_item', { itemId });
  return [...item.photos, ...item.documents].map((f) => f.id);
};

test('R7 R20 a public https url is fetched through the pinned connection and attached', async () => {
  const before = await files();
  const res = await agent.ok<{ changeId: string; file: { id: string } }>('attach_file', {
    itemId,
    kind: 'photo',
    url: 'https://files.example/photo.png',
  });
  expect(net.requests.map((r) => r.path)).toEqual(['/photo.png']);
  expect(net.connects.map((c) => c.servername)).toEqual(['files.example']);
  expect(await files()).toEqual([...before, res.file.id]);
});

test.each([404, 500, 503])(
  'R9 R20 a %i answer through attach_file url → UPSTREAM_ERROR; nothing attached',
  async (status) => {
    const before = { files: await files(), changes: (await allHistory(agent)).length };
    const e = await agent.err('attach_file', {
      itemId,
      kind: 'photo',
      url: `https://files.example/status/${status}`,
    });
    expect({ status, code: e.code }).toEqual({ status, code: 'UPSTREAM_ERROR' });
    expect(net.requests.map((r) => r.path)).toEqual([`/status/${status}`]);
    expect({ files: await files(), changes: (await allHistory(agent)).length }).toEqual(before);
  }
);

test('R9 R20 a redirect to an unparseable Location ("https://[") → UPSTREAM_ERROR; nothing attached', async () => {
  const before = { files: await files(), changes: (await allHistory(agent)).length };
  const e = await agent.err('attach_file', {
    itemId,
    kind: 'photo',
    url: 'https://files.example/to-unparseable',
  });
  expect(e.code).toBe('UPSTREAM_ERROR');
  expect(net.requests.map((r) => r.path)).toEqual(['/to-unparseable']);
  expect({ files: await files(), changes: (await allHistory(agent)).length }).toEqual(before);
});

// plan-w3.md, Safe fetch: a redirect to a non-https URL is UPSTREAM_ERROR; a redirect to a private
// address stays INVALID_INPUT.
test('R9 R20 a redirect from https to http → UPSTREAM_ERROR; the http URL never connected; nothing attached', async () => {
  const before = { files: await files(), changes: (await allHistory(agent)).length };
  const e = await agent.err('attach_file', {
    itemId,
    kind: 'photo',
    url: 'https://files.example/to-http',
  });
  expect({
    code: e.code,
    requests: net.requests.map((r) => r.path),
    connects: net.connects.length,
  }).toEqual({
    code: 'UPSTREAM_ERROR',
    requests: ['/to-http'],
    connects: 1,
  });
  expect({ files: await files(), changes: (await allHistory(agent)).length }).toEqual(before);
});

test.each([
  ['a name resolving to 192.168.0.5', '/to-private'],
  ['the loopback literal 127.0.0.1', '/to-loopback-literal'],
])(
  'R9 R20 a redirect to %s → INVALID_INPUT; only the first hop connected; nothing attached',
  async (_l, path) => {
    net.dns['private.example'] = ['192.168.0.5'];
    const before = { files: await files(), changes: (await allHistory(agent)).length };
    const e = await agent.err('attach_file', {
      itemId,
      kind: 'photo',
      url: `https://files.example${path}`,
    });
    expect({ code: e.code, connects: net.connects.map((c) => c.host) }).toEqual({
      code: 'INVALID_INPUT',
      connects: ['93.184.216.34'],
    });
    expect({ files: await files(), changes: (await allHistory(agent)).length }).toEqual(before);
  }
);

test.each([
  ['URL literal', 'https://[::7f00:1]/photo.png'],
  ['AAAA answer', 'https://compat.example/photo.png'],
])(
  'R9 R20 IPv4-compatible loopback ::7f00:1 as %s → INVALID_INPUT; nothing connected or attached',
  async (_l, url) => {
    net.dns['compat.example'] = ['::7f00:1'];
    const before = { files: await files(), changes: (await allHistory(agent)).length };
    const e = await agent.err('attach_file', { itemId, kind: 'photo', url });
    expect(e.code).toBe('INVALID_INPUT');
    expect(net.connects).toEqual([]);
    expect({ files: await files(), changes: (await allHistory(agent)).length }).toEqual(before);
  }
);

// inferred: `url` and `base64` are alternatives (CONTRACT: "url … or base64"); both is bad input.
test('R9 attach_file with both url and base64 → INVALID_INPUT; nothing fetched or attached', async () => {
  const before = { files: await files(), changes: (await allHistory(agent)).length };
  const e = await agent.err('attach_file', {
    itemId,
    kind: 'photo',
    url: 'https://files.example/photo.png',
    base64: PNG_B64,
    mimeType: 'image/png',
  });
  expect(e.code).toBe('INVALID_INPUT');
  expect(net.requests).toEqual([]);
  expect({ files: await files(), changes: (await allHistory(agent)).length }).toEqual(before);
});

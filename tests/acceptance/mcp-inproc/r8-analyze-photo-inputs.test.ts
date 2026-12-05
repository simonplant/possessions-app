import dns from 'node:dns';
import tls from 'node:tls';
import { startFakeAnthropic, type FakeAnthropic } from '../../support/fake-anthropic';
import { startFakeNetwork, type FakeNetwork } from '../../support/fake-network';
import { InprocAgent, boot, rawToolsCall } from '../../support/inproc-mcp';
import { PDF_B64, PNG_B64 } from '../../support/mcp';

// R8 analyze_photo inputs and progress, in process. The vision call goes to the fake Claude API; a
// `url` is fetched through the fake DNS and TLS boundary (as in r20-attach-url.test.ts), so a
// public url is a valid input on its own.

let net: FakeNetwork;
let fake: FakeAnthropic;
let agent: InprocAgent;

type LookupCb = (err: Error | null, address?: unknown, family?: number) => void;
const lookupVia = async (hostname: string, opts: unknown) => {
  const all = typeof opts === 'object' && opts !== null && (opts as { all?: boolean }).all;
  const answers = await net.resolve(hostname);
  return all ? answers : answers[0];
};

const queueVision = (text: string) =>
  fetch(`${fake.url}/__fake/replies`, { method: 'POST', body: JSON.stringify({ text }) });
const resetVision = () => fetch(`${fake.url}/__fake/reset`, { method: 'POST' });
const visionRequests = async () =>
  (await (await fetch(`${fake.url}/__fake/requests`)).json()) as unknown[];
const REPLY = JSON.stringify([
  { name: 'Kettle', category: 'Kitchen', description: 'Steel', estimatedValue: 30, confidence: 0.8 },
]);

beforeAll(async () => {
  net = await startFakeNetwork();
  jest.spyOn(dns.promises, 'lookup').mockImplementation(((h: string, o?: unknown) =>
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

  fake = await startFakeAnthropic();
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
    ANTHROPIC_API_KEY: 'fake-key',
    ANTHROPIC_BASE_URL: fake.url,
  });
  agent = await InprocAgent.connect();
});
beforeEach(async () => {
  net.requests.length = 0;
  await resetVision();
});
afterAll(async () => {
  await agent?.close();
  await fake?.close();
  await net?.close();
  jest.restoreAllMocks();
});

describe('R8 one image source', () => {
  test('control: a public url alone is analysed', async () => {
    await queueVision(REPLY);
    const r = await agent.ok<{ candidates: Array<{ name: string }> }>('analyze_photo', {
      url: 'https://files.example/photo.png',
    });
    expect(r.candidates.map((c) => c.name)).toEqual(['Kettle']);
  });

  // inferred: url, base64 and captureId are alternatives (CONTRACT R8: "url, base64, or captureId");
  // two at once is bad input, and the vision call is not made.
  test.each([
    ['url with captureId', () => ({ url: 'https://files.example/photo.png' })],
    ['base64 with captureId', () => ({ base64: PNG_B64 })],
  ])('%s → INVALID_INPUT; no vision call', async (label, source) => {
    await queueVision(REPLY);
    const e = await agent.err('analyze_photo', { ...source(), captureId: crypto.randomUUID() });
    expect({ label, code: e.code, vision: (await visionRequests()).length }).toEqual({
      label,
      code: 'INVALID_INPUT',
      vision: 0,
    });
  });

  test('base64 that is not a supported image (a PDF) → INVALID_INPUT naming base64; no vision call', async () => {
    await queueVision(REPLY);
    const e = await agent.err('analyze_photo', { base64: PDF_B64 });
    expect({
      code: e.code,
      field: e.field,
      named: e.message.includes('base64'),
      vision: (await visionRequests()).length,
    }).toEqual({ code: 'INVALID_INPUT', field: 'base64', named: true, vision: 0 });
  });
});

// inferred: the plan names the candidate fields but no default values; a reply without category or
// description still yields both as strings, and the fields it did carry pass through.
test('R8 a vision reply without category or description: candidates still carry both', async () => {
  await queueVision(JSON.stringify([{ name: 'Mug', estimatedValue: 5, confidence: 0.5 }]));
  const r = await agent.ok<{ candidates: Array<Record<string, unknown>> }>('analyze_photo', {
    base64: PNG_B64,
  });
  expect(r.candidates).toHaveLength(1);
  const c = r.candidates[0];
  expect({
    name: c.name,
    estimatedValue: c.estimatedValue,
    confidence: c.confidence,
    category: typeof c.category,
    description: typeof c.description,
  }).toEqual({
    name: 'Mug',
    estimatedValue: 5,
    confidence: 0.5,
    category: 'string',
    description: 'string',
  });
});

describe('R8 progress only with a progressToken', () => {
  const progressOf = (messages: Array<{ method?: string }>) =>
    messages.filter((m) => m.method === 'notifications/progress').length;
  const resultOf = (messages: Array<{ id?: number; result?: { isError?: boolean } }>) =>
    messages.find((m) => m.id === 7)?.result;

  test('control: with a progressToken, progress notifications arrive before the result', async () => {
    await queueVision(REPLY);
    const { messages } = await rawToolsCall(agent.key.key, {
      name: 'analyze_photo',
      arguments: { base64: PNG_B64 },
      _meta: { progressToken: 'p-1' },
    });
    const r = resultOf(messages);
    expect(!!r && !(r.isError ?? false)).toBe(true);
    expect(progressOf(messages)).toBeGreaterThanOrEqual(1);
  });

  test('without a progressToken, no progress notification is sent', async () => {
    await queueVision(REPLY);
    const { messages } = await rawToolsCall(agent.key.key, {
      name: 'analyze_photo',
      arguments: { base64: PNG_B64 },
    });
    const r = resultOf(messages);
    expect({ result: !!r && !(r.isError ?? false), progress: progressOf(messages) }).toEqual({
      result: true,
      progress: 0,
    });
  });
});

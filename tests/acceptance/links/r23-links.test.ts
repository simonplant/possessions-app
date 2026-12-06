import { readFileSync } from 'node:fs';
import { Session } from '../../support/client';
import { Agent, PNG_B64, seed, type FileOut, type Seed } from '../../support/mcp';
import {
  captureLinkRows,
  linkRowsText,
  photoForm,
  png,
  tokenOf,
  viewLinkRows,
  type CaptureLinkOut,
  type ViewLinkOut,
} from '../../support/links';
import { appOrigin, userIdOf } from '../../support/web';

// R23 (plan-w6.md, Tokens; Web; Tests: R23): link tokens are stored as sha256 hex only, never logged;
// token responses carry `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `X-Robots-Tag: noindex`.

const readLog = () => {
  const path = process.env.E2E_SERVER_LOG;
  if (!path) throw new Error('E2E_SERVER_LOG unset: run through jest.e2e.config.mjs');
  return readFileSync(path, 'utf8');
};
async function logContaining(needle: string, timeoutMs = 5000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const log = readLog();
    if (log.includes(needle) || Date.now() > deadline) return log;
    await new Promise((r) => setTimeout(r, 100));
  }
}

let owner: Session;
let ownerId: string;
let a: Agent;
let s: Seed;
let photo: FileOut;
let viewToken: string;
let itemCaptureToken: string;
let placeCaptureToken: string;

const upload = async (token: string) =>
  new Session().fetch(`/api/capture/${token}`, {
    method: 'POST',
    headers: { origin: appOrigin() },
    body: photoForm([{ bytes: await png(), type: 'image/png', name: 'r23.png' }]),
  });

beforeAll(async () => {
  owner = await Session.newUser();
  ownerId = (await userIdOf(owner.email)) as string;
  a = await Agent.connect(owner);
  s = await seed(a, ' r23');
  photo = (
    await a.ok<{ file: FileOut }>('attach_file', { itemId: s.drill.id, kind: 'photo', base64: PNG_B64, mimeType: 'image/png' })
  ).file;
  viewToken = tokenOf((await a.ok<ViewLinkOut>('get_view_link', { view: 'item', id: s.drill.id })).url);
  itemCaptureToken = tokenOf((await a.ok<CaptureLinkOut>('create_capture_link', { itemId: s.drill.id })).url);
  placeCaptureToken = tokenOf((await a.ok<CaptureLinkOut>('create_capture_link', { placeId: s.bin3.id })).url);
  await (await upload(itemCaptureToken)).arrayBuffer();
  await (await upload(placeCaptureToken)).arrayBuffer();
  await (await new Session().fetch(`/v/${viewToken}`)).arrayBuffer();
  await (await new Session().fetch(`/capture/${placeCaptureToken}`)).arrayBuffer();
}, 60_000);
afterAll(async () => {
  await a?.close();
});

const tokens = () => [viewToken, itemCaptureToken, placeCaptureToken];
/** A token and its random part without the `vl_` / `cl_` prefix. */
const forms = (t: string) => [t, t.slice(3)];

describe('R23 link tokens are stored hashed', () => {
  test('R23 every link row has a 64-hex token_hash; no row of the three tables holds a token', async () => {
    const views = await viewLinkRows(ownerId);
    const captures = await captureLinkRows(ownerId);
    const text = await linkRowsText(ownerId);
    expect({
      views: views.length,
      captureLinks: captures.length,
      hashes: [...views, ...captures].every((r) => /^[0-9a-f]{64}$/.test(r.token_hash)),
      leaked: tokens().flatMap(forms).filter((t) => text.includes(t)),
    }).toEqual({ views: 1, captureLinks: 2, hashes: true, leaked: [] });
  });
});

describe('R23 the server log', () => {
  test('R23 holds the link tool lines but no token, after tool calls, visits and uploads', async () => {
    const log = await logContaining('tool=create_capture_link');
    // The per-call line (plan-w3.md, Logging) of these tools must be there, or the absence check proves nothing.
    const lines = log.split('\n').filter((l) => l.includes('tools/call'));
    expect({
      viewTool: lines.some((l) => l.includes('tool=get_view_link')),
      captureTool: lines.some((l) => l.includes('tool=create_capture_link')),
      leaked: tokens().flatMap(forms).filter((t) => readLog().includes(t)),
    }).toEqual({ viewTool: true, captureTool: true, leaked: [] });
  });
});

describe('R23 token responses: no-referrer, no-store, noindex', () => {
  const REQUESTS: Array<[string, () => Promise<Response>]> = [
    ['GET /v/<token>', () => new Session().fetch(`/v/${viewToken}`)],
    ['GET /api/v/<token>/files/<id>', () => new Session().fetch(`/api/v/${viewToken}/files/${photo.id}`)],
    ['GET /capture/<token>', () => new Session().fetch(`/capture/${placeCaptureToken}`)],
    ['POST /api/capture/<token>', () => upload(placeCaptureToken)],
  ];
  test.each(REQUESTS)('R23 %s', async (label, request) => {
    const res = await request();
    await res.arrayBuffer();
    expect({
      label,
      ok: res.ok,
      referrer: res.headers.get('referrer-policy'),
      noStore: (res.headers.get('cache-control') ?? '').includes('no-store'),
      noindex: (res.headers.get('x-robots-tag') ?? '').includes('noindex'),
    }).toEqual({ label, ok: true, referrer: 'no-referrer', noStore: true, noindex: true });
  });
});

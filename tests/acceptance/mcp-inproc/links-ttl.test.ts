import { InprocAgent, boot } from '../../support/inproc-mcp';
import {
  CAPTURE_TTL_DEFAULT,
  VIEW_TTL_DEFAULT,
  expiresAfter,
  newestCaptureLink,
  newestViewLink,
  type CaptureLinkOut,
  type ViewLinkOut,
} from '../../support/links';
import { seed } from '../../support/mcp';

// R16 R17 (plan-w6.md, Tokens): VIEW_LINK_TTL_SECONDS (default 86 400) and CAPTURE_LINK_TTL_SECONDS
// (default 3 600); a value that is not an integer ≥ 60 falls back to the default. Each row boots the MCP
// route afresh with exactly its environment (the other variable unset), so a value read at module load
// or per call is seen either way. expiresAt and the stored expires_at are both checked.

const APP = 'https://inventory.inproc.example';
type Env = { view?: string; capture?: string };

async function linksUnder(env: Env) {
  delete process.env.VIEW_LINK_TTL_SECONDS;
  delete process.env.CAPTURE_LINK_TTL_SECONDS;
  const vars: Record<string, string> = { NEXT_PUBLIC_APP_URL: APP, MCP_RATE_LIMIT_PER_MINUTE: '100000' };
  if (env.view !== undefined) vars.VIEW_LINK_TTL_SECONDS = env.view;
  if (env.capture !== undefined) vars.CAPTURE_LINK_TTL_SECONDS = env.capture;
  jest.resetModules();
  await boot(vars);
  const agent = await InprocAgent.connect();
  try {
    const s = await seed(agent, ' ttl');
    const tv = Date.now();
    const view = await agent.ok<ViewLinkOut>('get_view_link', { view: 'place', id: s.home.id });
    const viewRow = await newestViewLink(agent.userId);
    const tc = Date.now();
    const capture = await agent.ok<CaptureLinkOut>('create_capture_link', { placeId: s.bin3.id });
    const captureRow = await newestCaptureLink(agent.userId);
    return {
      view: { iso: view.expiresAt, stored: viewRow.expires_ms, t0: tv },
      capture: { iso: capture.expiresAt, stored: captureRow.expires_ms, t0: tc },
    };
  } finally {
    await agent.close();
  }
}

const within = (x: { iso: string; stored: number; t0: number }, ttl: number) => ({
  expiresAt: expiresAfter(x.iso, x.t0, ttl),
  stored: Math.abs(x.stored - Date.parse(x.iso)) <= 1000,
});

// inferred: an empty string is unset; a decimal, a negative number, leading junk and 0 are not integers ≥ 60.
const ROWS: Array<[string, Env, number, number]> = [
  ['both unset', {}, VIEW_TTL_DEFAULT, CAPTURE_TTL_DEFAULT],
  ['both empty', { view: '', capture: '' }, VIEW_TTL_DEFAULT, CAPTURE_TTL_DEFAULT],
  ['both not numbers', { view: 'abc', capture: 'soon' }, VIEW_TTL_DEFAULT, CAPTURE_TTL_DEFAULT],
  ['both 59 (below 60)', { view: '59', capture: '59' }, VIEW_TTL_DEFAULT, CAPTURE_TTL_DEFAULT],
  ['both 60 (the minimum)', { view: '60', capture: '60' }, 60, 60],
  ['both 61', { view: '61', capture: '61' }, 61, 61],
  ['both 60.5 (not an integer)', { view: '60.5', capture: '60.5' }, VIEW_TTL_DEFAULT, CAPTURE_TTL_DEFAULT],
  ['both 0', { view: '0', capture: '0' }, VIEW_TTL_DEFAULT, CAPTURE_TTL_DEFAULT],
  ['both -7200', { view: '-7200', capture: '-7200' }, VIEW_TTL_DEFAULT, CAPTURE_TTL_DEFAULT],
  ['both 120s (trailing junk)', { view: '120s', capture: '120s' }, VIEW_TTL_DEFAULT, CAPTURE_TTL_DEFAULT],
  ['view 7200 only', { view: '7200' }, 7200, CAPTURE_TTL_DEFAULT],
  ['capture 900 only', { capture: '900' }, VIEW_TTL_DEFAULT, 900],
  ['view 900, capture 172800', { view: '900', capture: '172800' }, 900, 172_800],
];

test.each(ROWS)('R16 R17 %s → the row’s view and capture TTLs', async (label, env, viewTtl, captureTtl) => {
  const got = await linksUnder(env);
  expect({ label, view: within(got.view, viewTtl), capture: within(got.capture, captureTtl) }).toEqual({
    label,
    view: { expiresAt: true, stored: true },
    capture: { expiresAt: true, stored: true },
  });
});

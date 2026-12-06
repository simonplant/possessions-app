import { NextRequest } from 'next/server';
import { d } from '../../support/domain';
import { setRequest } from '../../support/next-headers-fake';
import { APP, bootOAuth, sessionCookie } from '../../support/oauth-inproc';
import { createTestUser } from '../../support/users';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// plan-w5.md, Route changes / CSRF (R13): the app's own origin passes the Origin check. A request
// addressed to the server under another host than NEXT_PUBLIC_APP_URL (a LAN address, a tunnel) is
// same-origin when its Origin equals the origin the request was addressed to; any other Origin → 403.
// The loopback address is tests/known_bugs/origin-loopback-inproc.test.ts.

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const itemRoute = () => jest.requireActual<{ PATCH: Handler }>('@/app/api/items/[id]/route');

const ADDRESSED = ['http://192.168.1.20:3999', 'https://possessions-tunnel.example.net'];

beforeAll(async () => {
  await bootOAuth();
  expect(ADDRESSED.map((a) => new URL(a).origin)).not.toContain(new URL(APP).origin);
});

async function patchFrom(addressed: string, origin: string) {
  const u = await createTestUser();
  const {
    items: [item],
  } = await d.addItems(u.agent, [{ name: 'Origin mug' }]);
  const req = new NextRequest(new URL(`/api/items/${item.id}`, addressed), {
    method: 'PATCH',
    headers: {
      host: new URL(addressed).host,
      origin,
      cookie: await sessionCookie(u.userId),
      'content-type': 'application/json',
    },
    body: JSON.stringify({ name: 'Origin renamed' }),
  });
  setRequest(req);
  const res = await itemRoute().PATCH(req, { params: Promise.resolve({ id: item.id }) });
  const body = (await res.json().catch(() => ({}))) as { code?: string };
  return { status: res.status, code: body.code, name: (await d.getItem(u.userId, item.id)).name };
}

describe.each(ADDRESSED)('R13 addressed as %s', (addressed) => {
  const u = new URL(addressed);
  const otherScheme = `${u.protocol === 'http:' ? 'https:' : 'http:'}//${u.host}`;

  test('R13 Origin equal to the addressed origin (not NEXT_PUBLIC_APP_URL) → 200 and the item renamed', async () => {
    expect(await patchFrom(addressed, u.origin)).toEqual({ status: 200, code: undefined, name: 'Origin renamed' });
  });

  test.each([
    ['other port, same host', `${u.protocol}//${u.hostname}:4000`],
    ['other scheme, same host', otherScheme],
    ['other host', 'https://evil.example'],
    ['null', 'null'],
  ])('R13 %s (%s) → 403 FORBIDDEN, unchanged', async (_label, origin) => {
    expect(await patchFrom(addressed, origin)).toEqual({ status: 403, code: 'FORBIDDEN', name: 'Origin mug' });
  });
});

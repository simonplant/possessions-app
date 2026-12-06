import { NextRequest } from 'next/server';
import { d } from '../support/domain';
import { setRequest } from '../support/next-headers-fake';
import { bootOAuth, sessionCookie } from '../support/oauth-inproc';
import { createTestUser } from '../support/users';

jest.mock('next/headers', () => jest.requireActual('../support/next-headers-fake'));

// plan-w5.md, As built (R13): the Origin check accepts the origin the client addressed, the scheme from
// x-forwarded-proto. A proxy chain sends a list; the first value is the client's scheme.
// In process (needs jest.db.config.mjs): npx jest -c jest.db.config.mjs --testMatch '**/known_bugs/*.inproc.ts'

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const itemRoute = () => jest.requireActual<{ PATCH: Handler }>('@/app/api/items/[id]/route');

beforeAll(async () => {
  await bootOAuth();
});

test('R13 x-forwarded-proto "https, http": Origin https://tunnel.example → 200, renamed', async () => {
  const u = await createTestUser();
  const {
    items: [item],
  } = await d.addItems(u.agent, [{ name: 'Addressed mug' }]);
  const req = new NextRequest(new URL(`/api/items/${item.id}`, 'http://tunnel.example'), {
    method: 'PATCH',
    headers: {
      host: 'tunnel.example',
      'x-forwarded-proto': 'https, http',
      origin: 'https://tunnel.example',
      cookie: await sessionCookie(u.userId),
      'content-type': 'application/json',
    },
    body: JSON.stringify({ name: 'Addressed renamed' }),
  });
  setRequest(req);
  const res = await itemRoute().PATCH(req, { params: Promise.resolve({ id: item.id }) });
  const body = (await res.json().catch(() => ({}))) as { code?: string };
  expect({ status: res.status, code: body.code, name: (await d.getItem(u.userId, item.id)).name }).toEqual({
    status: 200,
    code: undefined,
    name: 'Addressed renamed',
  });
});

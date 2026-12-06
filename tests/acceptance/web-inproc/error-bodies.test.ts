import { NextRequest } from 'next/server';
import { d } from '../../support/domain';
import { setRequest } from '../../support/next-headers-fake';
import { APP, bootOAuth, sessionCookie } from '../../support/oauth-inproc';
import { createTestUser } from '../../support/users';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// CLAUDE.md, Routes: withAuth answers a request without a session 401; a thrown DomainError →
// 400/404/409 `{ error, code, field? }`. Exercised through PATCH /api/items/:id from the app's own origin.

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const itemRoute = () => jest.requireActual<{ PATCH: Handler }>('@/app/api/items/[id]/route');

beforeAll(async () => {
  await bootOAuth();
});

async function patch(itemId: string, payload: unknown, cookie?: string) {
  const headers: Record<string, string> = { origin: new URL(APP).origin, 'content-type': 'application/json' };
  if (cookie) headers.cookie = cookie;
  const req = new NextRequest(new URL(`/api/items/${itemId}`, APP), {
    method: 'PATCH',
    headers,
    body: JSON.stringify(payload),
  });
  setRequest(req);
  const res = await itemRoute().PATCH(req, { params: Promise.resolve({ id: itemId }) });
  const body = (await res.json().catch(() => ({}))) as { error?: unknown; code?: string; field?: string; data?: unknown };
  return { status: res.status, body };
}

async function owned() {
  const u = await createTestUser();
  const {
    items: [item],
  } = await d.addItems(u.agent, [{ name: 'Error mug' }]);
  return { u, item, name: async () => (await d.getItem(u.userId, item.id)).name };
}

test('R13 no session → 401 { error }, item unchanged', async () => {
  const { item, name } = await owned();
  const { status, body } = await patch(item.id, { name: 'Error renamed' });
  expect({ status, error: typeof body.error, data: body.data, name: await name() }).toEqual({
    status: 401,
    error: 'string',
    data: undefined,
    name: 'Error mug',
  });
});

// inferred: the route passes the path id to updateItem, whose NOT_FOUND names `itemId`
// (tests/acceptance/domain/r2-ownership.test.ts).
test('R13 another user’s item → 404 { error, code: NOT_FOUND, field: itemId }, owner’s item unchanged', async () => {
  const { item, name } = await owned();
  const bob = await createTestUser();
  const { status, body } = await patch(item.id, { name: 'Error renamed' }, await sessionCookie(bob.userId));
  expect({ status, error: typeof body.error, code: body.code, field: body.field, name: await name() }).toEqual({
    status: 404,
    error: 'string',
    code: 'NOT_FOUND',
    field: 'itemId',
    name: 'Error mug',
  });
});

test.each([
  ['an empty name', { name: '' }],
  ['a name of 256 characters', { name: 'x'.repeat(256) }],
])('R13 %s → 400 { error, code: INVALID_INPUT, field: name }, item unchanged', async (_label, payload) => {
  const { u, item, name } = await owned();
  const { status, body } = await patch(item.id, payload, await sessionCookie(u.userId));
  expect({ status, error: typeof body.error, code: body.code, field: body.field, name: await name() }).toEqual({
    status: 400,
    error: 'string',
    code: 'INVALID_INPUT',
    field: 'name',
    name: 'Error mug',
  });
});

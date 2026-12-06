import { NextRequest } from 'next/server';
import { mintKey } from '../../support/inproc-mcp';
import { d } from '../../support/domain';
import { setRequest } from '../../support/next-headers-fake';
import { APP, bootOAuth, sessionCookie } from '../../support/oauth-inproc';
import { withTestSql } from '../../support/sql';
import { createTestUser } from '../../support/users';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// plan-w5.md, As built (R13): the Origin check accepts the configured app origin (NEXT_PUBLIC_APP_URL) or
// the origin the client addressed: scheme + Host header, the scheme from x-forwarded-proto when present.
// Only POST|PUT|PATCH|DELETE are checked; a refused write → 403 `{ error, code: 'FORBIDDEN' }`, no change.

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type RouteModule = Partial<Record<'GET' | 'HEAD' | 'OPTIONS' | 'PATCH' | 'DELETE', Handler>>;
const itemRoute = () => jest.requireActual<RouteModule>('@/app/api/items/[id]/route');
const keyRoute = () => jest.requireActual<RouteModule>('@/app/api/api-keys/[id]/route');

const APP_ORIGIN = new URL(APP).origin;

beforeAll(async () => {
  await bootOAuth();
});

type Sent = { url: string; headers?: Record<string, string>; method?: string; handler?: 'PATCH' | 'GET' };

/** A fresh user's item, one request to the items route, and what it did to the item. */
async function patchItem({ url, headers = {}, method = 'PATCH', handler = 'PATCH' }: Sent) {
  const u = await createTestUser();
  const {
    items: [item],
  } = await d.addItems(u.agent, [{ name: 'Addressed mug' }]);
  const hasBody = method !== 'HEAD' && method !== 'GET';
  const req = new NextRequest(new URL(`/api/items/${item.id}`, url), {
    method,
    headers: {
      host: new URL(url).host,
      cookie: await sessionCookie(u.userId),
      ...(hasBody ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: hasBody ? JSON.stringify({ name: 'Addressed renamed' }) : undefined,
  });
  setRequest(req);
  const fn = itemRoute()[handler];
  if (!fn) throw new Error(`items route exports no ${handler}`);
  const res = await fn(req, { params: Promise.resolve({ id: item.id }) });
  const body = (await res.json().catch(() => ({}))) as { code?: string };
  return { status: res.status, code: body.code, name: (await d.getItem(u.userId, item.id)).name };
}

const OK = { status: 200, code: undefined, name: 'Addressed renamed' };
const REFUSED = { status: 403, code: 'FORBIDDEN', name: 'Addressed mug' };

describe('R13 the configured app origin is always accepted', () => {
  test('R13 addressed as http://10.0.0.5:4000 (Host 10.0.0.5:4000), Origin = NEXT_PUBLIC_APP_URL → 200, renamed', async () => {
    expect(APP_ORIGIN).not.toBe('http://10.0.0.5:4000');
    expect(await patchItem({ url: 'http://10.0.0.5:4000', headers: { origin: APP_ORIGIN } })).toEqual(OK);
  });
});

describe('R13 the addressed origin is scheme + the Host header, not the request URL', () => {
  const url = 'http://10.0.0.5:4000';
  const host = 'lan-box.example:5000';

  test('R13 Origin http://<Host header> → 200, renamed', async () => {
    expect(await patchItem({ url, headers: { host, origin: `http://${host}` } })).toEqual(OK);
  });

  test('R13 Origin = the URL’s own host (not the Host header) → 403 FORBIDDEN, unchanged', async () => {
    expect(await patchItem({ url, headers: { host, origin: 'http://10.0.0.5:4000' } })).toEqual(REFUSED);
  });
});

describe('R13 x-forwarded-proto sets the addressed scheme', () => {
  const url = 'http://tunnel.example';
  const via = (proto: string, origin: string) =>
    patchItem({ url, headers: { host: 'tunnel.example', 'x-forwarded-proto': proto, origin } });

  // "https, http" → 200 is tests/known_bugs/origin-forwarded-list.inproc.ts.
  test.each([['https'], [' https ']])(
    'R13 x-forwarded-proto %j: Origin https://tunnel.example → 200, renamed',
    async (proto) => {
      expect(await via(proto, 'https://tunnel.example')).toEqual(OK);
    }
  );

  test.each([['https'], ['https, http'], [' https ']])(
    'R13 x-forwarded-proto %j: Origin http://tunnel.example → 403 FORBIDDEN, unchanged',
    async (proto) => {
      expect(await via(proto, 'http://tunnel.example')).toEqual(REFUSED);
    }
  );
});

describe('R13 only writes are Origin-checked', () => {
  // inferred: withAuth judges the request's method, so a HEAD/OPTIONS request dispatched to the
  // withAuth-wrapped PATCH handler meets the same check; Next serves HEAD with the GET handler. Past the
  // check the PATCH handler runs its own body, so only the refusal is asserted.
  test.each([
    ['OPTIONS to the PATCH handler', 'OPTIONS', 'PATCH'],
    ['HEAD to the PATCH handler', 'HEAD', 'PATCH'],
    ['HEAD to the GET handler', 'HEAD', 'GET'],
  ] as const)('R13 %s from https://evil.example → not 403 FORBIDDEN', async (_label, method, handler) => {
    const r = await patchItem({ url: APP, method, handler, headers: { origin: 'https://evil.example' } });
    expect({ forbidden: r.status === 403 || r.code === 'FORBIDDEN' }).toEqual({ forbidden: false });
  });

  test('R13 control: PATCH to the same handler from https://evil.example → 403 FORBIDDEN, unchanged', async () => {
    expect(await patchItem({ url: APP, headers: { origin: 'https://evil.example' } })).toEqual(REFUSED);
  });

  test('R13 DELETE /api/api-keys/:id from https://evil.example → 403 FORBIDDEN, key still active', async () => {
    const u = await createTestUser();
    const key = await mintKey(u.userId, 'read');
    const active = () =>
      withTestSql(async (sql) => (await sql<{ a: boolean }[]>`select is_active as a from api_keys where id = ${key.id}`)[0]?.a);
    const req = new NextRequest(new URL(`/api/api-keys/${key.id}`, APP), {
      method: 'DELETE',
      headers: { cookie: await sessionCookie(u.userId), origin: 'https://evil.example' },
    });
    setRequest(req);
    const del = keyRoute().DELETE;
    if (!del) throw new Error('api-keys route exports no DELETE');
    const res = await del(req, { params: Promise.resolve({ id: key.id }) });
    const body = (await res.json().catch(() => ({}))) as { code?: string; error?: unknown };
    expect({ status: res.status, code: body.code, error: typeof body.error, active: await active() }).toEqual({
      status: 403,
      code: 'FORBIDDEN',
      error: 'string',
      active: true,
    });
  });
});

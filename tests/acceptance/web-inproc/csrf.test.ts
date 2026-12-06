import bcrypt from 'bcryptjs';
import { NextRequest } from 'next/server';
import { mintKey, rawPost } from '../../support/inproc-mcp';
import { d } from '../../support/domain';
import { setRequest } from '../../support/next-headers-fake';
import {
  APP,
  bootOAuth,
  connect,
  grantOf,
  registerDcr,
  revokedReason,
  sessionCookie,
} from '../../support/oauth-inproc';
import { withTestSql } from '../../support/sql';
import { createTestUser } from '../../support/users';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// plan-w5.md, Route changes / CSRF (R13), in process: a cookie-authenticated POST|PUT|PATCH|DELETE with an
// Origin other than the app origin → 403 `{ error, code: 'FORBIDDEN' }` and no change; the app origin
// succeeds; GET is not checked. PATCH /api/items/:id accepts exactly name, category, description, value.
// The real route handlers receive NextRequests with an Auth.js session cookie; possessions_test behind them.

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
const WRITES: Method[] = ['POST', 'PUT', 'PATCH', 'DELETE'];
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type RouteModule = Partial<Record<Method, Handler>>;

/** Literal paths keep each route in Jest's graph, so Stryker's related-test selection reaches withAuth. */
const ROUTES = {
  item: () => jest.requireActual<RouteModule>('@/app/api/items/[id]/route'),
  undo: () => jest.requireActual<RouteModule>('@/app/api/changes/[id]/undo/route'),
  key: () => jest.requireActual<RouteModule>('@/app/api/api-keys/[id]/route'),
  grant: () => jest.requireActual<RouteModule>('@/app/api/oauth/grants/[id]/route'),
  account: () => jest.requireActual<RouteModule>('@/app/api/auth/delete-account/route'),
};
type RouteName = keyof typeof ROUTES;

const FOREIGN: Array<[string, string]> = [
  ['other host', 'https://evil.example'],
  ['other port', 'https://inventory.inproc.example:8443'],
  ['other scheme', 'http://inventory.inproc.example'],
  ['null', 'null'],
];
const PASSWORD = 'Inproc-csrf-password-1!';
const LOOPBACK = 'http://127.0.0.1/callback';
let clientId: string;

beforeAll(async () => {
  await bootOAuth();
  clientId = (await registerDcr({ client_name: 'Csrf agent', redirect_uris: [LOOPBACK] })).client_id;
});

type Fixture = {
  userId: string;
  path: string;
  params: Record<string, string>;
  /** The observable state a write through the route would change. */
  state: () => Promise<unknown>;
};

const itemState = (userId: string, itemId: string) =>
  d.getItem(userId, itemId).then(
    (i) => ({ name: i.name, category: i.category ?? null }),
    (e: { code?: string }) => ({ code: e.code })
  );
const mcpStatus = async (token: string) => (await rawPost({ authorization: `Bearer ${token}` })).status;

async function withItem() {
  const u = await createTestUser();
  const {
    items: [item],
  } = await d.addItems(u.agent, [{ name: 'Csrf mug' }]);
  return { u, item };
}

// inferred: the password lives bcrypt-hashed in `users.password`, as sign-up stores it (bcryptjs is the
// app's dependency).
async function userWithPassword() {
  const u = await createTestUser();
  const hash = await bcrypt.hash(PASSWORD, 10);
  await withTestSql((sql) => sql`update users set password = ${hash} where id = ${u.userId}`);
  return u;
}

const FIXTURES: Record<RouteName, () => Promise<Fixture>> = {
  item: async () => {
    const { u, item } = await withItem();
    return {
      userId: u.userId,
      path: `/api/items/${item.id}`,
      params: { id: item.id },
      state: () => itemState(u.userId, item.id),
    };
  },
  undo: async () => {
    const { u, item } = await withItem();
    const { changeId } = await d.updateItem(u.web, item.id, { name: 'Csrf patched' });
    return {
      userId: u.userId,
      path: `/api/changes/${changeId}/undo`,
      params: { id: changeId },
      state: () => itemState(u.userId, item.id),
    };
  },
  key: async () => {
    const u = await createTestUser();
    const key = await mintKey(u.userId, 'read');
    return {
      userId: u.userId,
      path: `/api/api-keys/${key.id}`,
      params: { id: key.id },
      state: async () => ({
        mcp: await mcpStatus(key.key),
        active: await withTestSql(async (sql) => (await sql<{ a: boolean }[]>`select is_active as a from api_keys where id = ${key.id}`)[0]?.a),
      }),
    };
  },
  grant: async () => {
    const u = await createTestUser();
    const { tokens } = await connect(u.userId, clientId, LOOPBACK);
    const grantId = (await grantOf(tokens.access_token)).id;
    return {
      userId: u.userId,
      path: `/api/oauth/grants/${grantId}`,
      params: { id: grantId },
      state: async () => ({ mcp: await mcpStatus(tokens.access_token), revoked: await revokedReason(grantId) }),
    };
  },
  account: async () => {
    const u = await userWithPassword();
    await d.addItems(u.agent, [{ name: 'Csrf chair' }]);
    return {
      userId: u.userId,
      path: '/api/auth/delete-account',
      params: {},
      state: () =>
        withTestSql(async (sql) => {
          const [r] = await sql<{ users: number; items: number }[]>`
            select (select count(*)::int from users where id = ${u.userId}) as users,
                   (select count(*)::int from items where user_id = ${u.userId} and deleted_at is null) as items`;
          return r;
        }),
    };
  },
};

/** The request body each write sends: the one that would succeed from the app's own origin. */
// inferred: delete-account takes `{ confirmation: 'DELETE', password }` (plan: typed DELETE plus password).
const BODIES: Partial<Record<`${RouteName} ${Method}`, unknown>> = {
  'item PATCH': { name: 'Csrf renamed' },
  'item PUT': { name: 'Csrf renamed' },
  'key PATCH': { name: 'Csrf renamed key' },
  'account POST': { confirmation: 'DELETE', password: PASSWORD },
};

async function send(route: RouteName, method: Method, f: Fixture, origin?: string, body?: unknown) {
  const payload = body ?? BODIES[`${route} ${method}`];
  const headers: Record<string, string> = { cookie: await sessionCookie(f.userId) };
  if (origin !== undefined) headers.origin = origin;
  if (payload !== undefined) headers['content-type'] = 'application/json';
  const req = new NextRequest(new URL(f.path, APP), {
    method,
    headers,
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  setRequest(req);
  const handler = ROUTES[route]()[method];
  if (!handler) throw new Error(`${route} route exports no ${method}`);
  return handler(req, { params: Promise.resolve(f.params) });
}

const bodyOf = async (res: Response) =>
  (await res
    .clone()
    .json()
    .catch(() => ({}))) as { error?: unknown; code?: string; field?: string; data?: { name?: string } };

const exported = (route: RouteName, methods: Method[]) => methods.filter((m) => !!ROUTES[route]()[m]);

/** The write each route must have (plan-w5.md, Tests → CSRF). */
const PLANNED: Array<[string, RouteName, Method]> = [
  ['PATCH /api/items/:id', 'item', 'PATCH'],
  ['POST /api/changes/:id/undo', 'undo', 'POST'],
  ['DELETE /api/api-keys/:id', 'key', 'DELETE'],
  ['DELETE /api/oauth/grants/:id', 'grant', 'DELETE'],
  ['POST /api/auth/delete-account', 'account', 'POST'],
];

describe('R13 CSRF: a foreign Origin on every write method the route exports → 403 FORBIDDEN, no change', () => {
  test.each(PLANNED)('R13 %s (and the route’s other writes)', async (_label, route, planned) => {
    const methods = exported(route, WRITES);
    expect(methods).toContain(planned);
    const seen: unknown[] = [];
    for (const method of methods) {
      for (const [kind, origin] of FOREIGN) {
        const f = await FIXTURES[route]();
        const before = await f.state();
        const res = await send(route, method, f, origin);
        const body = await bodyOf(res);
        seen.push({
          method,
          kind,
          status: res.status,
          code: body.code,
          error: typeof body.error,
          unchanged: JSON.stringify(await f.state()) === JSON.stringify(before),
        });
      }
    }
    expect(seen).toEqual(
      methods.flatMap((method) =>
        FOREIGN.map(([kind]) => ({ method, kind, status: 403, code: 'FORBIDDEN', error: 'string', unchanged: true }))
      )
    );
  });
});

describe('R13 CSRF: the app’s own Origin succeeds and changes state', () => {
  test.each(PLANNED)('R13 %s', async (label, route, method) => {
    const f = await FIXTURES[route]();
    const before = await f.state();
    const res = await send(route, method, f, new URL(APP).origin);
    expect({ label, ok: res.ok, status: res.status }).toEqual({ label, ok: true, status: res.status });
    expect({ label, changed: JSON.stringify(await f.state()) !== JSON.stringify(before) }).toEqual({
      label,
      changed: true,
    });
  });
});

// inferred: the check applies only when an Origin header is present (plan: "with an Origin other than the
// app origin"); a request without one is judged by the session alone.
describe('R13 CSRF: no Origin header succeeds and changes state', () => {
  test.each(PLANNED)('R13 %s', async (label, route, method) => {
    const f = await FIXTURES[route]();
    const before = await f.state();
    const res = await send(route, method, f);
    expect({ label, ok: res.ok, status: res.status }).toEqual({ label, ok: true, status: res.status });
    expect({ label, changed: JSON.stringify(await f.state()) !== JSON.stringify(before) }).toEqual({
      label,
      changed: true,
    });
  });
});

describe('R13 CSRF: GET is not checked', () => {
  test.each(FOREIGN)('R13 GET /api/items/:id from Origin %s (%s) → 200 with the item', async (_kind, origin) => {
    const f = await FIXTURES.item();
    const res = await send('item', 'GET', f, origin);
    expect({ status: res.status, name: (await bodyOf(res)).data?.name }).toEqual({ status: 200, name: 'Csrf mug' });
  });

  test('R13 every other GET these routes export, from a foreign Origin → not 403', async () => {
    const seen: Array<{ route: string; kind: string; forbidden: boolean }> = [];
    const expected: typeof seen = [];
    for (const route of Object.keys(ROUTES) as RouteName[]) {
      if (route === 'item' || exported(route, ['GET']).length === 0) continue;
      for (const [kind, origin] of FOREIGN) {
        const res = await send(route, 'GET', await FIXTURES[route](), origin);
        seen.push({ route, kind, forbidden: res.status === 403 });
        expected.push({ route, kind, forbidden: false });
      }
    }
    expect({ checked: seen.length > 0, seen }).toEqual({ checked: true, seen: expected });
  });
});

describe('R13 PATCH /api/items/:id: any other key → 400 INVALID_INPUT naming it; nothing changes', () => {
  test.each([
    ['state', { state: 'SOLD' }],
    ['placeId', { placeId: '00000000-0000-4000-8000-000000000000' }],
    ['quantity', { quantity: 3 }],
    ['notes', { notes: 'hidden' }],
    ['purchaseDate', { purchaseDate: '2020-01-01' }],
    ['quantity beside a valid name', { name: 'Sneaky', quantity: 3 }],
  ])('R13 %s', async (label, patch) => {
    const f = await FIXTURES.item();
    const before = await f.state();
    const changes = (await d.getHistory(f.userId, { itemId: f.params.id })).changes.length;
    const res = await send('item', 'PATCH', f, new URL(APP).origin, patch);
    const body = await bodyOf(res);
    const key = Object.keys(patch).find((k) => !['name', 'category', 'description', 'value'].includes(k));
    expect({
      label,
      status: res.status,
      code: body.code,
      named: body.field === key || String(body.error).includes(String(key)),
    }).toEqual({ label, status: 400, code: 'INVALID_INPUT', named: true });
    expect(await f.state()).toEqual(before);
    expect((await d.getHistory(f.userId, { itemId: f.params.id })).changes.length).toBe(changes);
  });

  test('R13 control: name, category, description and value together → 200 and the item shows them', async () => {
    const f = await FIXTURES.item();
    const res = await send('item', 'PATCH', f, new URL(APP).origin, {
      name: 'Csrf kettle',
      category: 'Kitchen',
      description: 'Blue',
      value: 25,
    });
    const item = await d.getItem(f.userId, f.params.id);
    expect({ status: res.status, name: item.name, category: item.category, description: item.description, value: item.value }).toEqual({
      status: 200,
      name: 'Csrf kettle',
      category: 'Kitchen',
      description: 'Blue',
      value: 25,
    });
  });
});

import { PASSWORD, Session } from '../../support/client';
import { Agent, createKey, rawMcp, type ItemDetail, type ItemOut } from '../../support/mcp';
import { connected, mcpWith } from '../../support/oauth';
import { FOREIGN_ORIGINS, appOrigin, ownedRows, signedIn, userIdOf } from '../../support/web';

// plan-w5.md, Route changes / CSRF (R13): a cookie-authenticated POST|PUT|PATCH|DELETE under /api with an
// Origin other than the app's → 403 `{ error, code: 'FORBIDDEN' }` and no change; same origin succeeds.

type Case = {
  /** Builds fresh state and returns the request and probes of its effect. */
  setup: () => Promise<{
    send: (origin: string) => Promise<Response>;
    /** The observable state the request would change. */
    state: () => Promise<unknown>;
  }>;
};

const withOrigin = (s: Session, path: string, method: string, origin: string, body?: unknown) =>
  s.fetch(path, {
    method,
    headers: { origin, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function userWithItem() {
  const user = await Session.newUser();
  const agent = await Agent.connect(user);
  const item = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Csrf mug' }] })).items[0];
  await agent.close();
  const name = async () => ((await (await user.fetch(`/api/items/${item.id}`)).json()) as { data: ItemDetail }).data.name;
  return { user, item, name };
}

const cases: Array<[string, Case]> = [
  [
    'PATCH /api/items/:id',
    {
      setup: async () => {
        const { user, item, name } = await userWithItem();
        return {
          send: (origin) => withOrigin(user, `/api/items/${item.id}`, 'PATCH', origin, { name: 'Csrf renamed' }),
          state: name,
        };
      },
    },
  ],
  [
    'POST /api/changes/:id/undo',
    {
      setup: async () => {
        const { user, item, name } = await userWithItem();
        const res = await user.json(`/api/items/${item.id}`, 'PATCH', { name: 'Csrf patched' });
        const { meta } = (await res.json()) as { meta: { changeId: string } };
        return {
          send: (origin) => withOrigin(user, `/api/changes/${meta.changeId}/undo`, 'POST', origin),
          state: name,
        };
      },
    },
  ],
  [
    'DELETE /api/api-keys/:id',
    {
      setup: async () => {
        const user = await Session.newUser();
        const key = await createKey(user, 'read');
        return {
          send: (origin) => withOrigin(user, `/api/api-keys/${key.id}`, 'DELETE', origin),
          state: async () => (await rawMcp({ authorization: `Bearer ${key.key}` })).status,
        };
      },
    },
  ],
  [
    'DELETE /api/oauth/grants/:id',
    {
      setup: async () => {
        const user = await Session.newUser();
        const { tokens } = await connected(user);
        const { data } = (await (await user.fetch('/api/oauth/grants')).json()) as { data: Array<{ id: string }> };
        return {
          send: (origin) => withOrigin(user, `/api/oauth/grants/${data[0].id}`, 'DELETE', origin),
          state: async () => (await mcpWith(tokens.access_token)).status,
        };
      },
    },
  ],
  [
    'POST /api/auth/delete-account',
    {
      setup: async () => {
        const user = await Session.newUser();
        const userId = (await userIdOf(user.email)) as string;
        return {
          // inferred: the body is `{ confirmation: 'DELETE', password }` (plan: typed DELETE plus password).
          send: (origin) =>
            withOrigin(user, '/api/auth/delete-account', 'POST', origin, { confirmation: 'DELETE', password: PASSWORD }),
          state: async () => ({ rows: (await ownedRows(userId)).users, signedIn: await signedIn(user) }),
        };
      },
    },
  ],
];

describe('R13 CSRF: a foreign Origin → 403 FORBIDDEN and no change', () => {
  test.each(cases.flatMap(([label, c]) => FOREIGN_ORIGINS.map((o) => [label, o, c] as const)))(
    'R13 %s from Origin %s',
    async (label, origin, c) => {
      const { send, state } = await c.setup();
      const before = await state();
      const res = await send(origin);
      const body = (await res.json().catch(() => ({}))) as { code?: string };
      expect({ label, origin, status: res.status, code: body.code }).toEqual({
        label,
        origin,
        status: 403,
        code: 'FORBIDDEN',
      });
      expect({ label, state: await state() }).toEqual({ label, state: before });
    }
  );
});

describe('R13 CSRF: the app’s own Origin succeeds and changes state', () => {
  test.each(cases)('R13 %s', async (label, c) => {
    const { send, state } = await c.setup();
    const before = await state();
    const res = await send(appOrigin());
    expect({ label, ok: res.ok, status: res.status }).toEqual({ label, ok: true, status: res.status });
    expect({ label, changed: JSON.stringify(await state()) !== JSON.stringify(before) }).toEqual({ label, changed: true });
  });
});

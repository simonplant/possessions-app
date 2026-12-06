import { PASSWORD, Session } from '../../support/client';
import { Agent, challenge, createKey, rawMcp, type ItemOut } from '../../support/mcp';
import { connected, mcpWith } from '../../support/oauth';
import { ownedRows, page, signedIn, userIdOf } from '../../support/web';

// plan-w5.md, Settings (R13): OAuth grants and API keys listed and revocable; key secret shown once;
// export JSON and CSV of the user's own items; delete account ends the session and removes items, keys
// and grants. Settings users run no `Agent` (it mints keys as it goes), so key lists are exact.

type GrantOut = { id: string; clientName: string };
const grants = async (s: Session) =>
  ((await (await s.fetch('/api/oauth/grants')).json()) as { data: GrantOut[] }).data;

describe('R13 grants', () => {
  test("R13 the settings page lists the user's grants only; revoke kills that oat_", async () => {
    const user = await Session.newUser();
    const mine = await connected(user);
    const other = await Session.newUser();
    const theirs = await connected(other);

    const before = await page(user, '/settings');
    expect({
      status: before.status,
      mine: before.text.includes(mine.client.client_name),
      theirs: before.text.includes(theirs.client.client_name),
    }).toEqual({ status: 200, mine: true, theirs: false });

    const [g] = await grants(user);
    const del = await user.fetch(`/api/oauth/grants/${g.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    const mcp = await mcpWith(mine.tokens.access_token);
    expect({ status: mcp.status, challenge: mcp.headers.get('www-authenticate') }).toEqual({
      status: 401,
      challenge: challenge(),
    });
    expect((await mcpWith(theirs.tokens.access_token)).status).toBe(200);

    const after = await page(user, '/settings');
    expect({ status: after.status, listed: after.text.includes(mine.client.client_name) }).toEqual({
      status: 200,
      listed: false,
    });
  });
});

describe('R13 API keys', () => {
  test('R13 create returns the secret once; listed afterwards without it; revoke → 401', async () => {
    const user = await Session.newUser();
    const res = await user.json('/api/api-keys', 'POST', { name: 'Once key', scope: 'read_write' });
    const { data } = (await res.json()) as { data: { id: string; key: string } };
    expect({ status: res.status, pos: data.key.startsWith('pos_') }).toEqual({ status: 201, pos: true });

    const list = await user.fetch('/api/api-keys');
    const listed = await list.text();
    const settings = await page(user, '/settings');
    expect({
      listStatus: list.status,
      listed: listed.includes(data.id),
      listSecret: listed.includes(data.key),
      page: settings.status,
      pageName: settings.text.includes('Once key'),
      pageSecret: settings.html.includes(data.key),
    }).toEqual({ listStatus: 200, listed: true, listSecret: false, page: 200, pageName: true, pageSecret: false });

    expect((await rawMcp({ authorization: `Bearer ${data.key}` })).status).toBe(200);
    const del = await user.fetch(`/api/api-keys/${data.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect((await rawMcp({ authorization: `Bearer ${data.key}` })).status).toBe(401);
  });
});

describe('R13 export', () => {
  let user: Session;
  let mine: ItemOut[];
  let theirs: ItemOut[];
  beforeAll(async () => {
    user = await Session.newUser();
    const other = await Session.newUser();
    const add = async (s: Session, names: string[]) => {
      const a = await Agent.connect(s);
      const r = await a.ok<{ items: ItemOut[] }>('add_items', { items: names.map((name) => ({ name })) });
      await a.close();
      return r.items;
    };
    mine = await add(user, ['Export owl lamp', 'Export owl rug']);
    theirs = await add(other, ['Export stranger vase']);
  });

  // inferred: `GET /api/export?format=json|csv` exports the whole inventory (no scope = everything).
  test.each(['json', 'csv'])('R13 %s holds the user’s items only', async (format) => {
    const res = await user.fetch(`/api/export?format=${format}`);
    const body = await res.text();
    expect({
      format,
      status: res.status,
      type: (res.headers.get('content-type') ?? '').includes(format === 'json' ? 'json' : 'csv'),
      mine: mine.map((i) => body.includes(i.name)),
      theirs: theirs.map((i) => body.includes(i.name)),
    }).toEqual({ format, status: 200, type: true, mine: [true, true], theirs: [false] });
  });
});

describe('R13 delete account', () => {
  test('R13 typed DELETE plus password: the session ends; items, keys and grants are gone', async () => {
    const user = await Session.newUser();
    const userId = (await userIdOf(user.email)) as string;
    const a = await Agent.connect(user);
    await a.ok('add_items', { items: [{ name: 'Doomed chair' }, { name: 'Doomed table' }] });
    await a.close();
    const key = await createKey(user, 'read');
    const { tokens } = await connected(user);
    expect(await ownedRows(userId)).toEqual({ users: 1, items: 2, keys: expect.any(Number), grants: 1 });
    expect(await signedIn(user)).toBe(true);

    // inferred: the body is `{ confirmation: 'DELETE', password }` (plan: typed DELETE plus password).
    const res = await user.json('/api/auth/delete-account', 'POST', { confirmation: 'DELETE', password: PASSWORD });
    expect({ status: res.status, body: await res.text() }).toEqual({ status: 200, body: expect.any(String) });

    expect(await ownedRows(userId)).toEqual({ users: 0, items: 0, keys: 0, grants: 0 });
    expect(await signedIn(user)).toBe(false);
    expect((await rawMcp({ authorization: `Bearer ${key.key}` })).status).toBe(401);
    expect((await mcpWith(tokens.access_token)).status).toBe(401);
  });

  test.each([
    ['a wrong password', { confirmation: 'DELETE', password: 'not-the-password' }],
    ['no typed DELETE', { confirmation: 'delete', password: PASSWORD }],
  ])('R13 %s → refused; nothing removed', async (label, body) => {
    const user = await Session.newUser();
    const userId = (await userIdOf(user.email)) as string;
    const res = await user.json('/api/auth/delete-account', 'POST', body);
    // A refusal by the route itself: 4xx, but not the 404/405 of a route that is not there.
    const refused = res.status >= 400 && res.status < 500 && ![404, 405].includes(res.status);
    expect({ label, status: res.status, refused }).toEqual({ label, status: res.status, refused: true });
    expect((await ownedRows(userId)).users).toBe(1);
    expect(await signedIn(user)).toBe(true);
  });
});

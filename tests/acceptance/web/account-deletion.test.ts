import { PASSWORD, Session, baseUrl } from '../../support/client';
import { Agent, type ItemOut } from '../../support/mcp';
import { withTestSql } from '../../support/sql';
import { ownedRows, page, userIdOf } from '../../support/web';

// plan-w5.md, Route changes / Settings (R13): POST /api/auth/delete-account with `{ confirmation: 'DELETE',
// password }` (password omitted for OAuth-only accounts) deletes the account and all data and ends the
// session, every session of the account, not just the one that asked. `/api/auth/*` allows five requests
// a minute per address and sign-up spends four, so each jar below speaks from its own address.

const SCREENS = ['/', '/activity', '/settings'];

/** Where each screen sends the session, and what PATCH of the item answers. */
async function access(s: Session, itemId: string) {
  const screens: Record<string, string> = {};
  for (const path of SCREENS) {
    const p = await page(s, path);
    const to = p.location ? new URL(p.location, baseUrl()).pathname : null;
    screens[path] = p.status >= 300 && p.status < 400 ? `redirect ${to}` : String(p.status);
  }
  const patch = await s.json(`/api/items/${itemId}`, 'PATCH', { name: 'Ghost write' });
  await patch.arrayBuffer();
  return { screens, patch: patch.status };
}

const SIGNED_OUT = {
  screens: Object.fromEntries(SCREENS.map((p) => [p, 'redirect /auth/signin'])),
  patch: 401,
};

describe('R13 delete account ends every session of the account', () => {
  test('R13 a second sign-in and a replayed copied cookie are both signed out; a second delete → 401', async () => {
    const first = await Session.newUser();
    const userId = (await userIdOf(first.email)) as string;
    const a = await Agent.connect(first);
    const [item] = (await a.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Shared-session lamp' }] })).items;
    await a.close();
    const second = new Session();
    await second.signIn(first.email);
    const replay = first.copy();
    const signedIn = {
      screens: Object.fromEntries(SCREENS.map((p) => [p, '200'])),
      patch: 200,
    };
    expect(await access(second, item.id)).toEqual(signedIn);

    const res = await first.json('/api/auth/delete-account', 'POST', { confirmation: 'DELETE', password: PASSWORD });
    expect({ status: res.status, body: await res.text() }).toEqual({ status: 200, body: expect.any(String) });
    expect((await ownedRows(userId)).users).toBe(0);

    expect({ second: await access(second, item.id), replay: await access(replay, item.id) }).toEqual({
      second: SIGNED_OUT,
      replay: SIGNED_OUT,
    });

    const again = await replay.json('/api/auth/delete-account', 'POST', { confirmation: 'DELETE', password: PASSWORD });
    expect({ status: again.status, body: await again.text() }).toEqual({ status: 401, body: expect.any(String) });
  });
});

// inferred: an OAuth-only account is a users row without a password and with an Auth.js `accounts` row;
// a credentials sign-in leaves a valid session cookie when the password is then removed.
async function oauthOnlyUser() {
  const s = await Session.newUser();
  const userId = (await userIdOf(s.email)) as string;
  await withTestSql(async (sql) => {
    await sql`update users set password = null where id = ${userId}`;
    await sql`insert into accounts (user_id, type, provider, provider_account_id)
              values (${userId}, 'oidc', 'google', ${`g-${userId}`})`;
  });
  const a = await Agent.connect(s);
  await a.ok('add_items', { items: [{ name: 'Oauth-only chair' }] });
  await a.close();
  return { s, userId };
}

describe('R13 delete account for an OAuth-only account (no password)', () => {
  test('R13 typed DELETE without password → deleted; the session ends', async () => {
    const { s, userId } = await oauthOnlyUser();
    expect(await ownedRows(userId)).toEqual({ users: 1, items: 1, keys: expect.any(Number), grants: 0 });
    const res = await s.json('/api/auth/delete-account', 'POST', { confirmation: 'DELETE' });
    expect({ status: res.status, body: await res.text() }).toEqual({ status: 200, body: expect.any(String) });
    expect(await ownedRows(userId)).toEqual({ users: 0, items: 0, keys: 0, grants: 0 });
    const p = await page(s, '/settings');
    expect({ status: p.status, to: p.location && new URL(p.location, baseUrl()).pathname }).toEqual({
      status: expect.any(Number),
      to: '/auth/signin',
    });
  });

  test('R13 a wrong confirmation → refused; nothing removed', async () => {
    const { s, userId } = await oauthOnlyUser();
    const res = await s.json('/api/auth/delete-account', 'POST', { confirmation: 'delete' });
    // A refusal by the route itself: 4xx, but not the 404/405 of a route that is not there.
    const refused = res.status >= 400 && res.status < 500 && ![404, 405].includes(res.status);
    expect({ status: res.status, refused }).toEqual({ status: res.status, refused: true });
    expect(await ownedRows(userId)).toEqual({ users: 1, items: 1, keys: expect.any(Number), grants: 0 });
  });
});

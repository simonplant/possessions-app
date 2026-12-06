import { Session } from '../../support/client';
import { Agent, createKey } from '../../support/mcp';
import { connected, grantsOf, refresh } from '../../support/oauth';
import { withTestSql } from '../../support/sql';
import { escapeHtml, page, pageText, rowOf } from '../../support/web';

// plan-w5.md, Settings (R13): OAuth grants show client name, scopes, created, last used; API keys show
// name, prefix, scopes, created, last used, expiry. Everything is backdated to OLD first, so a date of the
// current year in a row can only be a last use.
// inferred: dates render with their year; each grant and key is its own row (`rowOf`).

const OLD = '2021-03-14T12:00:00Z';
const THIS_YEAR = String(new Date().getFullYear());
const rowText = (html: string, name: string) => pageText(rowOf(html, escapeHtml(name)) ?? '');
const years = (text: string) => ({ old: text.includes('2021'), thisYear: text.includes(THIS_YEAR) });

test('R13 a refreshed grant shows a last-used date; a grant never refreshed shows its connection date only', async () => {
  const user = await Session.newUser();
  const used = await connected(user);
  const idle = await connected(user);
  const ids = (await grantsOf(user.email)).map((g) => g.id);
  expect(ids.length).toBe(2);
  await withTestSql(async (sql) => {
    await sql`update oauth_grants set created_at = ${OLD} where id in ${sql(ids)}`;
    await sql`update oauth_access_tokens set created_at = ${OLD} where grant_id in ${sql(ids)}`;
    await sql`update oauth_refresh_tokens set created_at = ${OLD} where grant_id in ${sql(ids)}`;
  });

  const r = await refresh(used.ip, used.client.client_id, used.tokens.refresh_token);
  expect(r.status).toBe(200);

  const p = await page(user, '/settings');
  const usedRow = rowText(p.html, used.client.client_name);
  const idleRow = rowText(p.html, idle.client.client_name);
  expect({
    status: p.status,
    used: { listed: !!usedRow, lastUsed: /last used/i.test(usedRow), ...years(usedRow) },
    idle: { listed: !!idleRow, ...years(idleRow) },
  }).toEqual({
    status: 200,
    used: { listed: true, lastUsed: true, old: true, thisYear: true },
    idle: { listed: true, old: true, thisYear: false },
  });
});

type KeyJson = { id: string; lastUsedAt: string | null };

test('R13 an API key used over MCP shows last used on /settings and lastUsedAt in the API; an unused key shows none', async () => {
  const user = await Session.newUser();
  const usedKey = await createKey(user, 'read_write', { name: 'Lastused busy key' });
  const idleKey = await createKey(user, 'read', { name: 'Lastused idle key' });
  await withTestSql(
    (sql) => sql`update api_keys set created_at = ${OLD} where id in ${sql([usedKey.id, idleKey.id])}`
  );

  const a = await Agent.connect(user, { key: usedKey });
  await a.ok('inventory_summary', {});
  await a.close();

  const list = (await (await user.fetch('/api/api-keys')).json()) as { data: KeyJson[] };
  const json = (id: string) => list.data.find((k) => k.id === id);
  expect({
    used: typeof json(usedKey.id)?.lastUsedAt,
    usedSet: json(usedKey.id)?.lastUsedAt != null,
    idle: json(idleKey.id)?.lastUsedAt,
  }).toEqual({ used: 'string', usedSet: true, idle: null });

  const p = await page(user, '/settings');
  const usedRow = rowText(p.html, usedKey.name);
  const idleRow = rowText(p.html, idleKey.name);
  expect({
    status: p.status,
    used: { listed: !!usedRow, ...years(usedRow) },
    idle: { listed: !!idleRow, ...years(idleRow) },
  }).toEqual({
    status: 200,
    used: { listed: true, old: true, thisYear: true },
    idle: { listed: true, old: true, thisYear: false },
  });
});

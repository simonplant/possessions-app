import { Session } from '../../support/client';
import { Agent, type ItemDetail, type ItemOut } from '../../support/mcp';
import { withTestSql } from '../../support/sql';
import { page } from '../../support/web';

// plan-w5.md, Item screen (R13): the item page shows the description; a light edit of one field leaves the
// others as stored. MCP output caps text at 2000 (R21), the page and the store do not.

/** 6000 characters of numbered tokens: any cut, gap or reorder breaks the match. */
const LONG = Array.from({ length: 1000 }, (_, i) => `d${String(i).padStart(4, '0')}`)
  .join(' ')
  .padEnd(6000, 'z');

const stored = (id: string) =>
  withTestSql(async (sql) => (await sql<{ d: string }[]>`select description as d from items where id = ${id}`)[0]?.d);

test('R13 a 6000-character description written by MCP is shown whole; a name-only PATCH leaves it', async () => {
  expect(LONG.length).toBe(6000);
  const user = await Session.newUser();
  const a = await Agent.connect(user);
  const [item] = (await a.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Long tale' }] })).items;
  await a.ok('update_item', { itemId: item.id, description: LONG });

  const before = await page(user, `/items/${item.id}`);
  const mcpBefore = (await a.ok<ItemDetail>('get_item', { itemId: item.id })).description;
  expect({ status: before.status, whole: before.text.includes(LONG), stored: await stored(item.id) }).toEqual({
    status: 200,
    whole: true,
    stored: LONG,
  });

  const res = await user.json(`/api/items/${item.id}`, 'PATCH', { name: 'Long tale renamed' });
  expect(res.status).toBe(200);
  const after = await page(user, `/items/${item.id}`);
  const got = await a.ok<ItemDetail>('get_item', { itemId: item.id });
  await a.close();
  expect({
    name: got.name,
    mcp: got.description === mcpBefore,
    stored: await stored(item.id),
    whole: after.text.includes(LONG),
  }).toEqual({ name: 'Long tale renamed', mcp: true, stored: LONG, whole: true });
});

import { Session, baseUrl } from '../../support/client';
import { Agent, type ItemOut } from '../../support/mcp';

// plan-w5.md, Route changes / CSRF (R13): a cookie-authenticated write whose Origin is neither the app
// origin nor the origin the request was addressed to → 403 and no change. The server is addressed as
// http://127.0.0.1:<port>; http://localhost:<port> is another origin to the browser.

test('R13 PATCH addressed to 127.0.0.1 with Origin http://localhost:<port> → 403 FORBIDDEN, unchanged', async () => {
  const user = await Session.newUser();
  const a = await Agent.connect(user);
  const [item] = (await a.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Loopback mug' }] })).items;
  const origin = `http://localhost:${new URL(baseUrl()).port}`;
  expect(new URL(baseUrl()).hostname).toBe('127.0.0.1');
  const res = await user.fetch(`/api/items/${item.id}`, {
    method: 'PATCH',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Loopback renamed' }),
  });
  const body = (await res.json().catch(() => ({}))) as { code?: string };
  const name = (await a.ok<ItemOut>('get_item', { itemId: item.id })).name;
  await a.close();
  expect({ status: res.status, code: body.code, name }).toEqual({ status: 403, code: 'FORBIDDEN', name: 'Loopback mug' });
});

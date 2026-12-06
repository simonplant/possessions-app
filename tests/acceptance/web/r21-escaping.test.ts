import { Session } from '../../support/client';
import { Agent, allHistory, type ItemDetail, type ItemOut } from '../../support/mcp';
import { page } from '../../support/web';

// plan-w5.md, R21: item text is untrusted. A name holding markup and a right-to-left override renders as
// text on the grid, the item page and the activity page: no live markup, no bidi control.

const RLO = '‮';
const NAME = `<script>alert(1)</script> Evil${RLO}gnp.exe`;
const DESCRIPTION = '<img src=x onerror=alert(2)> described';

let user: Session;
let agent: Agent;
let item: ItemOut;
let stored: ItemDetail;

beforeAll(async () => {
  user = await Session.newUser();
  agent = await Agent.connect(user);
  item = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: NAME, description: DESCRIPTION }] })).items[0];
  stored = await agent.ok<ItemDetail>('get_item', { itemId: item.id });
});
afterAll(async () => {
  await agent?.close();
});

const withoutScripts = (html: string) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');

describe('R21 untrusted text renders escaped', () => {
  test.each([
    ['grid /', () => '/'],
    ['item page', () => `/items/${item.id}`],
    ['activity', () => '/activity'],
  ])('R21 %s', async (label, path) => {
    const p = await page(user, path());
    // The name as R21 returns it (control and bidi characters stripped) is what the page shows; on
    // Activity it is shown as far as the change summary carries it.
    expect(stored.name.includes(RLO)).toBe(false);
    const [change] = await allHistory(agent);
    const expected = label === 'activity' ? String(change.summary) : stored.name;
    expect({
      label,
      status: p.status,
      shown: p.text.includes(expected),
      liveScript: p.html.includes('<script>alert(1)</script>'),
      liveImg: /<img[^>]*onerror=alert\(2\)/i.test(p.html),
      rlo: withoutScripts(p.html).includes(RLO),
    }).toEqual({ label, status: 200, shown: true, liveScript: false, liveImg: false, rlo: false });
  });
});

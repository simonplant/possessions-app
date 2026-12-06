import { Session } from '../../support/client';
import { Agent, allHistory, type ChangeOut, type ItemOut } from '../../support/mcp';
import { escapeHtml, page, rowOf } from '../../support/web';

// plan-w5.md, Activity and Item (R13, R4): an undo button per change not already undone. Each button is
// named for the change it undoes, so a screen reader hears which one.
// inferred: the button's `aria-label` carries "Undo" and the change summary as get_history returns it.

const decode = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

const ariaLabels = (html: string) =>
  [...html.matchAll(/<button\b[^>]*\baria-label="([^"]*)"[^>]*>/gi)].map((m) => decode(m[1]));

let user: Session;
let changes: ChangeOut[];
let item: ItemOut;

beforeAll(async () => {
  user = await Session.newUser();
  const a = await Agent.connect(user);
  [item] = (await a.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Labelled kettle' }] })).items;
  const res = await user.json(`/api/items/${item.id}`, 'PATCH', { description: 'Labelled description' });
  if (res.status !== 200) throw new Error(`PATCH ${res.status}: ${await res.text()}`);
  changes = await allHistory(a, { itemId: item.id });
  await a.close();
});

test.each([
  ['/activity', () => '/activity'],
  ['item page', () => `/items/${item.id}`],
])('R13 %s: each change row’s undo button has an aria-label naming its summary', async (label, path) => {
  expect(changes.length).toBe(2);
  const summaries = changes.map((c) => String(c.summary));
  expect(summaries.filter((x) => summaries.some((y) => y !== x && y.includes(x)))).toEqual([]);
  const p = await page(user, path());
  expect(p.status).toBe(200);
  const seen = summaries.map((summary) => {
    const row = rowOf(p.html, escapeHtml(summary)) ?? '';
    return { summary, named: ariaLabels(row).some((l) => /undo/i.test(l) && l.includes(summary)) };
  });
  expect({ label, seen }).toEqual({ label, seen: summaries.map((summary) => ({ summary, named: true })) });
});

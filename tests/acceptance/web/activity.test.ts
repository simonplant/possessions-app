import { Session } from '../../support/client';
import { Agent, allHistory, type ChangeOut, type ItemDetail, type ItemOut } from '../../support/mcp';
import { escapeHtml, itemLinks, nextLink, page, pathOf, rowOf, rowsOf } from '../../support/web';

// plan-w5.md, Activity (R13, R4): every change newest first, 50 per page (?cursor=), with actor ("You"
// for user, else clientName) and undone state; undo through POST /api/changes/:id/undo.
// inferred: each change's summary (as get_history returns it) is rendered verbatim.

const summaryOf = (c: ChangeOut) => String(c.summary);

describe('R13 R4 activity lists agent and web changes; undo restores', () => {
  let user: Session;
  let agent: Agent;
  let item: ItemOut;
  let agentChange: ChangeOut;
  let webChangeId: string;

  beforeAll(async () => {
    user = await Session.newUser();
    agent = await Agent.connect(user);
    item = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Activity kettle' }] })).items[0];
    [agentChange] = await allHistory(agent);
    const res = await user.json(`/api/items/${item.id}`, 'PATCH', { name: 'Activity kettle renamed' });
    if (res.status !== 200) throw new Error(`PATCH ${res.status}: ${await res.text()}`);
    webChangeId = ((await res.json()) as { meta: { changeId: string } }).meta.changeId;
  });
  afterAll(async () => {
    await agent?.close();
  });

  test('R13 both changes listed with their actor: You for the web, the client name for the agent', async () => {
    const p = await page(user, '/activity');
    const changes = await allHistory(agent);
    const web = changes.find((c) => c.changeId === webChangeId) as ChangeOut;
    expect({ web: web.actorType, agent: agentChange.actorType }).toEqual({ web: 'user', agent: 'agent' });
    expect({
      webInAgent: summaryOf(agentChange).includes(summaryOf(web)),
      agentInWeb: summaryOf(web).includes(summaryOf(agentChange)),
    }).toEqual({ webInAgent: false, agentInWeb: false });
    const webRow = rowOf(p.html, escapeHtml(summaryOf(web))) ?? '';
    const agentRow = rowOf(p.html, escapeHtml(summaryOf(agentChange))) ?? '';
    expect({
      status: p.status,
      webRow: !!webRow,
      webActor: /\bYou\b/.test(webRow),
      agentRow: !!agentRow,
      agentActor: agentRow.includes(escapeHtml(agentChange.clientName)),
      agentNotYou: /\bYou\b/.test(agentRow),
    }).toEqual({ status: 200, webRow: true, webActor: true, agentRow: true, agentActor: true, agentNotYou: false });
  });

  test('R13 newest first', async () => {
    const p = await page(user, '/activity');
    const [newest, older] = await allHistory(agent);
    const at = (c: ChangeOut) => p.html.indexOf(escapeHtml(summaryOf(c)));
    expect({ newest: at(newest) >= 0, older: at(older) >= 0, order: at(newest) < at(older) }).toEqual({
      newest: true,
      older: true,
      order: true,
    });
  });

  test('R4 undo of the web change restores the name; the page shows it undone and the undo row; a second undo → 409', async () => {
    const res = await user.fetch(`/api/changes/${webChangeId}/undo`, { method: 'POST' });
    const { data } = (await res.json()) as { data: { changeId: string } };
    expect(res.status).toBe(200);
    expect((await agent.ok<ItemDetail>('get_item', { itemId: item.id })).name).toBe('Activity kettle');

    const changes = await allHistory(agent);
    const undo = changes.find((c) => c.changeId === data.changeId) as ChangeOut;
    const undone = changes.find((c) => c.changeId === webChangeId) as ChangeOut;
    const p = await page(user, '/activity');
    // The undone change's own row: the one holding its summary but not the undo's (an undo's summary
    // may quote the change it undoes).
    const undoneRow =
      rowsOf(p.html, escapeHtml(summaryOf(undone))).find((r) => !r.includes(escapeHtml(summaryOf(undo)))) ?? '';
    // inferred: an undone change's row says "undone".
    expect({
      undoRow: p.html.includes(escapeHtml(summaryOf(undo))),
      undoneMarked: /undone/i.test(undoneRow),
      agentRowNotMarked: /undone/i.test(rowOf(p.html, escapeHtml(summaryOf(agentChange))) ?? 'undone'),
    }).toEqual({ undoRow: true, undoneMarked: true, agentRowNotMarked: false });

    const again = await user.fetch(`/api/changes/${webChangeId}/undo`, { method: 'POST' });
    expect(again.status).toBe(409);
    expect((await allHistory(agent)).length).toBe(changes.length);
  });

  test("R4 the web undoes the agent's change: the item is gone", async () => {
    const res = await user.fetch(`/api/changes/${agentChange.changeId}/undo`, { method: 'POST' });
    expect(res.status).toBe(200);
    expect((await user.fetch(`/api/items/${item.id}`)).status).toBe(404);
    expect(itemLinks((await page(user, '/')).html).has(item.id)).toBe(false);
  });
});

describe('R13 activity pages 50 changes at a time', () => {
  test('R13 page 1 holds the newest 50; its Next link (?cursor=) leads to the rest', async () => {
    const user = await Session.newUser();
    const agent = await Agent.connect(user);
    // 53 changes whose summaries name their item ("Set <name> to <state>"): add_items summaries can
    // repeat, so the items are created in one call and each change after it is a state change.
    const names = Array.from({ length: 53 }, (_, i) => `Act-${String(i).padStart(3, '0')}`);
    const items = [
      ...(await agent.ok<{ items: ItemOut[] }>('add_items', { items: names.slice(0, 50).map((name) => ({ name })) })).items,
      ...(await agent.ok<{ items: ItemOut[] }>('add_items', { items: names.slice(50).map((name) => ({ name })) })).items,
    ];
    for (const it of items) await agent.ok('set_item_state', { itemId: it.id, state: 'LOANED' });
    const all = (await allHistory(agent)).slice(0, 53);
    await agent.close();
    expect(all.length).toBe(53);
    // Each change is identifiable on the page by its summary alone.
    const summaries = all.map(summaryOf);
    expect(new Set(summaries).size).toBe(53);
    expect(summaries.filter((x) => summaries.some((y) => y !== x && y.includes(x)))).toEqual([]);

    const p1 = await page(user, '/activity');
    const shown1 = all.filter((c) => p1.html.includes(escapeHtml(summaryOf(c))));
    expect(shown1.map((c) => c.changeId)).toEqual(all.slice(0, 50).map((c) => c.changeId));

    const next = nextLink(p1.html);
    expect(next && new URL(next, 'http://x').pathname).toBe('/activity');
    const p2 = await page(user, pathOf(next as string));
    const shown2 = all.filter((c) => p2.html.includes(escapeHtml(summaryOf(c))));
    expect({ status: p2.status, ids: shown2.map((c) => c.changeId) }).toEqual({
      status: 200,
      ids: all.slice(50).map((c) => c.changeId),
    });
  }, 120_000);
});

import { Session } from '../../support/client';
import { Agent, allHistory, type ItemDetail, type ItemOut } from '../../support/mcp';
import { page } from '../../support/web';

// plan-w5.md, Route changes and Tests (R13 item edit / R3): PATCH /api/items/:id accepts exactly name,
// category, description, value; any other key → 400 INVALID_INPUT naming it; the edit is a history row
// with actorType user and the web actor (plan-w2.md, Web actor: principalId web, clientName
// "Possessions web").

let user: Session;
let agent: Agent;
let item: ItemOut;

beforeAll(async () => {
  user = await Session.newUser();
  agent = await Agent.connect(user);
  item = (
    await agent.ok<{ items: ItemOut[] }>('add_items', {
      items: [{ name: 'Edit me', category: 'Misc', description: 'before', value: 10, quantity: 1 }],
    })
  ).items[0];
});
afterAll(async () => {
  await agent?.close();
});

const snapshot = async () => {
  const i = await agent.ok<ItemDetail>('get_item', { itemId: item.id });
  return { name: i.name, category: i.category, description: i.description, value: i.value, quantity: i.quantity, state: i.state, notes: i.notes, placeId: i.placeId };
};

describe('R13 PATCH light-edit fields → 200, one user history row each', () => {
  test.each([
    ['name', 'Edited name'],
    ['category', 'Kitchen'],
    ['description', 'after'],
    ['value', 25.5],
  ] as const)('R13 R3 %s', async (field, value) => {
    const res = await user.json(`/api/items/${item.id}`, 'PATCH', { [field]: value });
    const body = (await res.json()) as { data?: Record<string, unknown>; meta?: { changeId?: string } };
    const sent = field === 'value' ? Number(body.data?.[field]) : body.data?.[field];
    expect({ field, status: res.status, value: sent }).toEqual({ field, status: 200, value });
    expect((await snapshot())[field]).toEqual(value);
    const [latest] = await allHistory(agent, { itemId: item.id });
    expect({
      field,
      changeId: latest.changeId,
      actorType: latest.actorType,
      principalId: latest.principalId,
      clientName: latest.clientName,
    }).toEqual({
      field,
      changeId: body.meta?.changeId,
      actorType: 'user',
      principalId: 'web',
      clientName: 'Possessions web',
    });
  });
});

describe('R13 PATCH any other key → 400 INVALID_INPUT naming it; nothing changes', () => {
  test.each([
    ['state', { state: 'SOLD' }],
    ['placeId', { placeId: '00000000-0000-4000-8000-000000000000' }],
    ['quantity', { quantity: 3 }],
    ['notes', { notes: 'hidden' }],
    ['counterparty', { counterparty: 'Sam' }],
    ['deletedAt', { deletedAt: '2026-01-01T00:00:00Z' }],
    ['quantity beside a valid name', { name: 'Sneaky', quantity: 3 }],
  ])('R13 %s', async (label, patch) => {
    const before = await snapshot();
    const changes = (await allHistory(agent, { itemId: item.id })).length;
    const res = await user.json(`/api/items/${item.id}`, 'PATCH', patch);
    const body = (await res.json()) as { error?: string; code?: string; field?: string };
    const key = Object.keys(patch).find((k) => !['name', 'category', 'description', 'value'].includes(k)) as string;
    expect({
      label,
      status: res.status,
      code: body.code,
      named: body.field === key || String(body.error).includes(key),
    }).toEqual({ label, status: 400, code: 'INVALID_INPUT', named: true });
    expect(await snapshot()).toEqual(before);
    expect((await allHistory(agent, { itemId: item.id })).length).toBe(changes);
  });
});

test('R13 R21 PATCH a name holding U+0000 → 400 naming name; nothing changes', async () => {
  const before = await snapshot();
  const res = await user.json(`/api/items/${item.id}`, 'PATCH', { name: `bad${String.fromCodePoint(0)}name` });
  const body = (await res.json()) as { field?: string; error?: string };
  expect({ status: res.status, named: body.field === 'name' || String(body.error).includes('name') }).toEqual({
    status: 400,
    named: true,
  });
  expect(await snapshot()).toEqual(before);
});

test('R13 after an edit the item page shows the new values', async () => {
  const res = await user.json(`/api/items/${item.id}`, 'PATCH', {
    name: 'Shown name',
    category: 'Shownware',
    description: 'shown description',
    value: 77,
  });
  expect(res.status).toBe(200);
  const p = await page(user, `/items/${item.id}`);
  expect({
    status: p.status,
    name: p.text.includes('Shown name'),
    category: p.text.includes('Shownware'),
    description: p.text.includes('shown description'),
    value: /\b77\b/.test(p.text),
  }).toEqual({ status: 200, name: true, category: true, description: true, value: true });
});

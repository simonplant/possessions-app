import { InprocAgent, boot } from '../../support/inproc-mcp';
import { allHistory, seed, type Seed } from '../../support/mcp';

// plan-w3.md, Tools: get_history's ChangeOut carries `entities: { entity, entityId, name? }[]`, no raw
// rows. A change lists each entity it touched once, with its name. change_rows' primary key
// (changeId, entity, entityId) holds one row per entity, so "touched twice" is reached through a tool
// call that names the same item twice.

let agent: InprocAgent;
let s: Seed;
beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  agent = await InprocAgent.connect();
  s = await seed(agent, ' hist');
});
afterAll(async () => {
  await agent?.close();
});

const entitiesOf = async (changeId: string) => {
  const c = (await allHistory(agent)).find((x) => x.changeId === changeId);
  if (!c) throw new Error(`change ${changeId} not in get_history`);
  return [...c.entities].sort((a, b) => a.entityId.localeCompare(b.entityId));
};

// inferred: an itemId repeated in move_items is accepted and moves the item once (CONTRACT leaves it open).
test('a move naming the same item twice lists that item once, with its name, beside the other item', async () => {
  const { changeId } = await agent.ok<{ changeId: string }>('move_items', {
    itemIds: [s.drill.id, s.drill.id, s.lamp.id],
    toPlaceId: s.cabin.id,
  });
  expect(await entitiesOf(changeId)).toEqual(
    [
      { entity: 'item', entityId: s.drill.id, name: s.drill.name },
      { entity: 'item', entityId: s.lamp.id, name: s.lamp.name },
    ].sort((a, b) => a.entityId.localeCompare(b.entityId))
  );
});

test('an add_items change lists each new item once, with its name', async () => {
  const { changeId, items } = await agent.ok<{
    changeId: string;
    items: Array<{ id: string; name: string }>;
  }>('add_items', { items: [{ name: 'Hist cup' }, { name: 'Hist saucer' }] });
  expect(await entitiesOf(changeId)).toEqual(
    items
      .map((i) => ({ entity: 'item', entityId: i.id, name: i.name }))
      .sort((a, b) => a.entityId.localeCompare(b.entityId))
  );
});

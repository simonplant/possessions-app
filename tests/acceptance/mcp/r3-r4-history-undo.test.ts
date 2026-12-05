import { Session } from '../../support/client';
import {
  Agent,
  PNG_B64,
  WRITE_TOOLS,
  allHistory,
  normalize,
  seed,
  type ApiKey,
  type ChangeOut,
  type ItemOut,
  type Seed,
  type ToolName,
} from '../../support/mcp';

// R3: every MCP write's change carries actorType agent, principalId key:<apiKeyId>, clientName = key name.
// R4: every write tool's changeId undoes through undo_change and the reads return to their prior values;
// undoing an undone change, or a change whose rows changed since, is CONFLICT and changes nothing.

let agent: Agent;
beforeAll(async () => {
  agent = await Agent.connect(await Session.newUser());
});
afterAll(async () => {
  await agent?.close();
});

type Prepared = { args: Record<string, unknown>; read: () => Promise<unknown> };
const read = (tool: ToolName, args: Record<string, unknown>) => async () =>
  normalize(await agent.ok(tool, args));
const reads =
  (...rs: Array<() => Promise<unknown>>) =>
  async () => {
    const out: unknown[] = [];
    for (const r of rs) out.push(await r());
    return out;
  };

/** One write per tool, each on a fresh seed, with the reads that show its effect. */
const cases: Record<(typeof WRITE_TOOLS)[number], (s: Seed) => Promise<Prepared>> = {
  create_place: async (s) => ({
    args: { kind: 'area', name: 'Loft', parentId: s.home.id },
    read: read('list_places', {}),
  }),
  update_place: async (s) => ({
    args: { placeId: s.garage.id, name: 'Workshop' },
    read: reads(
      read('get_place', { placeId: s.garage.id }),
      read('get_item', { itemId: s.drill.id })
    ),
  }),
  delete_place: async (s) => {
    const { place } = await agent.ok<{ place: { id: string } }>('create_place', {
      kind: 'container',
      name: 'Empty crate',
      parentId: s.office.id,
    });
    return { args: { placeId: place.id }, read: read('list_places', {}) };
  },
  add_items: async (s) => ({
    args: { items: [{ name: 'Wrench', placeId: s.bin3.id, value: 25 }, { name: 'Pliers' }] },
    read: reads(read('get_place', { placeId: s.bin3.id }), read('inventory_summary', {})),
  }),
  update_item: async (s) => ({
    args: { itemId: s.drill.id, name: 'Hammer drill', description: 'SDS chuck', quantity: 2 },
    read: read('get_item', { itemId: s.drill.id }),
  }),
  move_items: async (s) => ({
    args: { itemIds: [s.drill.id, s.lamp.id], toPlaceId: s.cabin.id },
    read: reads(
      read('get_item', { itemId: s.drill.id }),
      read('get_item', { itemId: s.lamp.id }),
      read('get_place', { placeId: s.cabin.id })
    ),
  }),
  set_item_state: async (s) => ({
    args: {
      itemId: s.lamp.id,
      state: 'LOANED',
      note: 'for the party',
      counterparty: 'Sam',
      dueDate: '2027-01-15',
    },
    read: read('get_item', { itemId: s.lamp.id }),
  }),
  delete_item: async (s) => ({
    args: { itemId: s.lamp.id },
    read: reads(read('get_place', { placeId: s.office.id }), read('inventory_summary', {})),
  }),
  attach_file: async (s) => ({
    args: { itemId: s.drill.id, kind: 'photo', base64: PNG_B64, mimeType: 'image/png' },
    read: read('get_item', { itemId: s.drill.id }),
  }),
  undo_change: async (s) => {
    const { changeId } = await agent.ok<{ changeId: string }>('update_item', {
      itemId: s.drill.id,
      name: 'Renamed drill',
    });
    return { args: { changeId }, read: read('get_item', { itemId: s.drill.id }) };
  },
};

const expectAgentChange = (changes: ChangeOut[], changeId: string, key: ApiKey, tool: string) => {
  const c = changes.find((x) => x.changeId === changeId);
  expect({
    tool,
    found: !!c,
    actorType: c?.actorType,
    principalId: c?.principalId,
    clientName: c?.clientName,
  }).toEqual({
    tool,
    found: true,
    actorType: 'agent',
    principalId: `key:${key.id}`,
    clientName: key.name,
  });
};

describe('R3 R4 every write tool: agent attribution and undo', () => {
  test.each([...WRITE_TOOLS])('R3 R4 %s', async (tool) => {
    const s = await seed(agent, ` ${tool}`);
    const { args, read: readBack } = await cases[tool](s);
    const before = await readBack();

    const { result, key } = await agent.call(tool, args);
    expect({ tool, isError: result.isError ?? false }).toEqual({ tool, isError: false });
    const { changeId } = result.structuredContent as { changeId: string };
    expect(typeof changeId).toBe('string');
    expect(await readBack()).not.toEqual(before);

    // R3
    expectAgentChange(await allHistory(agent), changeId, key, tool);

    // R4 (for undo_change itself: the undo's own changeId is attributed above; undoing it is not
    // specified, so its R4 check is the CONFLICT test below).
    if (tool !== 'undo_change') {
      const undo = await agent.call('undo_change', { changeId });
      expect({ tool, isError: undo.result.isError ?? false }).toEqual({ tool, isError: false });
      const undoId = (undo.result.structuredContent as { changeId: string }).changeId;
      expect(undoId).not.toBe(changeId);
      expect({ tool, after: await readBack() }).toEqual({ tool, after: before });
      expectAgentChange(await allHistory(agent), undoId, undo.key, `undo of ${tool}`);
    }
  });
});

describe('R4 undo conflicts change nothing', () => {
  test('R4 undoing an already undone change → CONFLICT', async () => {
    const s = await seed(agent, ' twice');
    const { changeId } = await agent.ok<{ changeId: string }>('update_item', {
      itemId: s.drill.id,
      name: 'Once',
    });
    await agent.ok('undo_change', { changeId });
    const before = normalize(await agent.ok('get_item', { itemId: s.drill.id }));
    const historyBefore = (await allHistory(agent)).length;

    const e = await agent.err('undo_change', { changeId });
    expect(e.code).toBe('CONFLICT');
    expect(normalize(await agent.ok('get_item', { itemId: s.drill.id }))).toEqual(before);
    expect((await allHistory(agent)).length).toBe(historyBefore);
  });

  test('R4 undoing a change whose item was modified since → CONFLICT', async () => {
    const s = await seed(agent, ' stale');
    const { changeId } = await agent.ok<{ changeId: string }>('update_item', {
      itemId: s.drill.id,
      name: 'First',
    });
    await agent.ok('update_item', { itemId: s.drill.id, name: 'Second' });

    const e = await agent.err('undo_change', { changeId });
    expect(e.code).toBe('CONFLICT');
    expect((await agent.ok<ItemOut>('get_item', { itemId: s.drill.id })).name).toBe('Second');
  });
});

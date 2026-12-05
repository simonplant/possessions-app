import { Session } from '../../support/client';
import {
  Agent,
  PNG_B64,
  READ_TOOLS,
  WRITE_TOOLS,
  allHistory,
  contentText,
  insufficientScope,
  normalize,
  seed,
  type Seed,
} from '../../support/mcp';

// R2a: key scope `read` → inventory:read; `write`, `read_write` → inventory:read inventory:write. Read tools
// need inventory:read; write tools also need inventory:write, else an in-band FORBIDDEN tool error naming
// the scope with `_meta["mcp/www_authenticate"]` set, and nothing written.

let owner: Session;
let writer: Agent;
let reader: Agent;
let w: Seed;
let changeId: string;

beforeAll(async () => {
  owner = await Session.newUser();
  writer = await Agent.connect(owner, { scope: 'read_write' });
  reader = await Agent.connect(owner, { scope: 'read' });
  w = await seed(writer, ' r2a');
  changeId = (
    await writer.ok<{ changeId: string }>('update_item', { itemId: w.drill.id, quantity: 3 })
  ).changeId;
});
afterAll(async () => {
  await writer?.close();
  await reader?.close();
});

const readArgs = (s: Seed): Record<(typeof READ_TOOLS)[number], Record<string, unknown>> => ({
  search_items: { query: 'Drill' },
  get_item: { itemId: s.drill.id },
  list_places: {},
  get_place: { placeId: s.bin3.id },
  get_history: { itemId: s.drill.id },
  inventory_summary: {},
});

const writeArgs = (
  s: Seed,
  change: string
): Record<(typeof WRITE_TOOLS)[number], Record<string, unknown>> => ({
  create_place: { kind: 'location', name: 'Read-only attempt' },
  update_place: { placeId: s.cabin.id, name: 'Renamed' },
  delete_place: { placeId: s.cabin.id },
  add_items: { items: [{ name: 'Smuggled', placeId: s.bin3.id }] },
  update_item: { itemId: s.drill.id, name: 'Renamed' },
  move_items: { itemIds: [s.drill.id], toPlaceId: s.office.id },
  set_item_state: { itemId: s.drill.id, state: 'LOANED', counterparty: 'Sam' },
  delete_item: { itemId: s.lamp.id },
  attach_file: { itemId: s.drill.id, kind: 'photo', base64: PNG_B64, mimeType: 'image/png' },
  undo_change: { changeId: change },
});

describe('R2a a read key', () => {
  test.each([...READ_TOOLS])('R2a read key: %s works', async (tool) => {
    const { result } = await reader.call(tool, readArgs(w)[tool]);
    expect({ tool, isError: result.isError ?? false }).toEqual({ tool, isError: false });
  });

  test('R2a read key: every write tool → FORBIDDEN naming inventory:write, with the challenge in _meta; nothing written', async () => {
    const snapshot = async () => ({
      tree: normalize(await writer.ok('list_places', {})),
      drill: normalize(await writer.ok('get_item', { itemId: w.drill.id })),
      lamp: normalize(await writer.ok('get_item', { itemId: w.lamp.id })),
      history: (await allHistory(writer)).map((c) => c.changeId),
    });
    const before = await snapshot();

    const args = writeArgs(w, changeId);
    for (const tool of WRITE_TOOLS) {
      const e = await reader.err(tool, args[tool]);
      expect({
        tool,
        code: e.code,
        namesScope: e.message.includes('inventory:write'),
        textNamesScope: contentText(e.raw).includes('inventory:write'),
        challenge: e.raw._meta?.['mcp/www_authenticate'],
      }).toEqual({
        tool,
        code: 'FORBIDDEN',
        namesScope: true,
        textNamesScope: true,
        challenge: insufficientScope(),
      });
    }

    expect(await snapshot()).toEqual(before);
  });
});

describe('R2a write and read_write keys', () => {
  test.each(['write', 'read_write'] as const)('R2a a %s key reads and writes', async (scope) => {
    const a = await Agent.connect(owner, { scope });
    const read = await a.call('get_item', { itemId: w.drill.id });
    const write = await a.call('add_items', { items: [{ name: `Made by ${scope} key` }] });
    expect({
      scope,
      read: read.result.isError ?? false,
      write: write.result.isError ?? false,
    }).toEqual({
      scope,
      read: false,
      write: false,
    });
    await a.close();
  });
});

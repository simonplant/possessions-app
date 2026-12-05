import { Session } from '../../support/client';
import { Agent, contentText, seed, type Seed, type ToolName } from '../../support/mcp';

// R9: errors are `isError: true` with structuredContent `{ code, message, field? }` (the same in the text
// content), code ∈ the R9 set, and a message naming the field. Codes reached elsewhere: FORBIDDEN
// (r2a-scopes), RATE_LIMITED (r10-rate-limit), UPSTREAM_ERROR (r8-analyze-photo). INTERNAL has no
// trigger through the public interface; see the report.

const CODES = [
  'INVALID_INPUT',
  'NOT_FOUND',
  'FORBIDDEN',
  'CONFLICT',
  'RATE_LIMITED',
  'UPSTREAM_ERROR',
  'INTERNAL',
];

let agent: Agent;
let s: Seed;
beforeAll(async () => {
  agent = await Agent.connect(await Session.newUser());
  s = await seed(agent, ' r9');
});
afterAll(async () => {
  await agent?.close();
});

type Case = [
  label: string,
  tool: ToolName,
  args: () => Record<string, unknown>,
  code: string,
  field?: string,
];

const cases: Case[] = [
  ['get_item without itemId', 'get_item', () => ({}), 'INVALID_INPUT', 'itemId'],
  ['get_item with a numeric itemId', 'get_item', () => ({ itemId: 42 }), 'INVALID_INPUT', 'itemId'],
  // inferred: MCP input schemas reject unknown keys, naming the key (plan-w2 says this of the domain).
  [
    'get_place with an unknown key',
    'get_place',
    () => ({ placeId: s.home.id, color: 'red' }),
    'INVALID_INPUT',
    'color',
  ],
  [
    'set_item_state with an unknown state',
    'set_item_state',
    () => ({ itemId: s.drill.id, state: 'LOST' }),
    'INVALID_INPUT',
    'state',
  ],
  [
    'set_item_state with an impossible dueDate',
    'set_item_state',
    () => ({ itemId: s.drill.id, state: 'LOANED', dueDate: '2027-02-30' }),
    'INVALID_INPUT',
    'dueDate',
  ],
  [
    'update_item with a zero quantity',
    'update_item',
    () => ({ itemId: s.drill.id, quantity: 0 }),
    'INVALID_INPUT',
    'quantity',
  ],
  [
    'update_item with nothing to change',
    'update_item',
    () => ({ itemId: s.drill.id }),
    'INVALID_INPUT',
    undefined,
  ],
  [
    'get_history with an invalid since',
    'get_history',
    () => ({ since: 'yesterday' }),
    'INVALID_INPUT',
    'since',
  ],
  ['get_history with limit 101', 'get_history', () => ({ limit: 101 }), 'INVALID_INPUT', 'limit'],
  [
    'get_item with an unknown UUID',
    'get_item',
    () => ({ itemId: crypto.randomUUID() }),
    'NOT_FOUND',
    undefined,
  ],
  [
    'get_item with a malformed ID',
    'get_item',
    () => ({ itemId: 'not-a-uuid' }),
    'NOT_FOUND',
    undefined,
  ],
  [
    'undo_change with an unknown change',
    'undo_change',
    () => ({ changeId: crypto.randomUUID() }),
    'NOT_FOUND',
    undefined,
  ],
  [
    'delete_place with contents',
    'delete_place',
    () => ({ placeId: s.home.id }),
    'CONFLICT',
    undefined,
  ],
];

describe('R9 tool errors', () => {
  test.each(cases)('R9 %s → %s', async (label, tool, args, code, field) => {
    const e = await agent.err(tool, args());
    expect({ label, code: e.code, inSet: CODES.includes(e.code) }).toEqual({
      label,
      code,
      inSet: true,
    });
    expect(typeof e.message).toBe('string');
    expect(e.message.length).toBeGreaterThan(0);
    if (field !== undefined) {
      expect({ label, field: e.field, messageNamesField: e.message.includes(field) }).toEqual({
        label,
        field,
        messageNamesField: true,
      });
    }
    // The text content carries the same error.
    const text = contentText(e.raw);
    expect({ label, hasCode: text.includes(e.code), hasMessage: text.includes(e.message) }).toEqual(
      {
        label,
        hasCode: true,
        hasMessage: true,
      }
    );
  });

  test('R9 an unknown tool is not a tool result: the call is refused', async () => {
    // inferred: an unknown tool name is a protocol error (JSON-RPC), not a tool result.
    await expect(agent.callUnlisted('drop_database', {})).rejects.toThrow();
  });
});

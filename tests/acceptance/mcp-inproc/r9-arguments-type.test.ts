import { createTestUser } from '../../support/users';
import { boot, mintKey, rawToolsCall } from '../../support/inproc-mcp';

// R9 (plan-w3.md, Errors): the tool itself answers a bad argument with INVALID_INPUT naming the field.
// inferred: `arguments` that is not an object breaks MCP's tools/call request shape, so the SDK answers
// JSON-RPC invalid params (-32602) before any tool runs; the tool never sees it. `arguments` omitted
// reaches the tool as no arguments.

let key: string;
beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  key = (await mintKey((await createTestUser()).userId)).key;
});

const replyTo = async (params: unknown) => {
  const { status, messages } = await rawToolsCall(key, params);
  return { status, reply: messages.find((m) => m.id === 7) };
};

test('control: a raw tools/call with object arguments succeeds', async () => {
  const { status, reply } = await replyTo({ name: 'list_places', arguments: {} });
  expect({
    status,
    error: reply?.error,
    result: !!reply?.result,
    isError: reply?.result?.isError ?? false,
  }).toEqual({ status: 200, error: undefined, result: true, isError: false });
});

describe.each(['list_places', 'get_item'])('%s', (tool) => {
  test.each([
    ['an array', []],
    ['a string', 'x'],
    ['a number', 42],
  ])('arguments as %s → JSON-RPC invalid params naming arguments; no tool result', async (label, args) => {
    const { reply } = await replyTo({ name: tool, arguments: args });
    expect({
      tool,
      label,
      code: reply?.error?.code,
      named: reply?.error?.message.includes('arguments') ?? false,
      result: reply?.result,
    }).toEqual({ tool, label, code: -32602, named: true, result: undefined });
  });
});

test('arguments omitted: list_places runs', async () => {
  const { reply } = await replyTo({ name: 'list_places' });
  expect({ result: !!reply?.result, isError: reply?.result?.isError ?? false }).toEqual({
    result: true,
    isError: false,
  });
});

test('arguments omitted: get_item → INVALID_INPUT naming itemId', async () => {
  const { reply } = await replyTo({ name: 'get_item' });
  const sc = reply?.result?.structuredContent as { code?: string; field?: string } | undefined;
  expect({ isError: reply?.result?.isError, code: sc?.code, field: sc?.field }).toEqual({
    isError: true,
    code: 'INVALID_INPUT',
    field: 'itemId',
  });
});

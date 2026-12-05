import { createTestUser } from '../../support/users';
import { boot, mintKey, rawToolsCall } from '../../support/inproc-mcp';
import { MODERN } from '../../support/mcp';

// R9 (plan-w3.md, Errors): the SDK passes input through unvalidated and the tool itself answers a bad
// argument with INVALID_INPUT. Here the whole `arguments` value is not an object.
// inferred: a root-level error names no field, so `field` is absent; `arguments` omitted reaches the
// tool as no arguments.

let key: string;
beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  key = (await mintKey((await createTestUser()).userId)).key;
});

// 2026-07-28 requests carry a per-request `_meta` envelope (MCP 2026-07-28, keys from the SDK).
const ENVELOPE = {
  'io.modelcontextprotocol/protocolVersion': MODERN,
  'io.modelcontextprotocol/clientInfo': { name: 'possessions-inproc-raw', version: '1.0.0' },
  'io.modelcontextprotocol/clientCapabilities': {},
};

const replyTo = async (params: Record<string, unknown>, headers: Record<string, string> = {}) => {
  const modern = headers['mcp-protocol-version'] === MODERN;
  const body = modern ? { ...params, _meta: ENVELOPE } : params;
  const { status, messages } = await rawToolsCall(
    key,
    body,
    modern ? { ...headers, 'mcp-method': 'tools/call', 'mcp-name': String(params.name) } : headers
  );
  return { status, reply: messages.find((m) => m.id === 7) };
};

test.each([
  ['2025-11-25', {}],
  [MODERN, { 'mcp-protocol-version': MODERN }],
])('control (%s): a raw tools/call with object arguments succeeds', async (_rev, headers) => {
  const { status, reply } = await replyTo({ name: 'list_places', arguments: {} }, headers);
  expect({
    status,
    error: reply?.error,
    result: !!reply?.result,
    isError: reply?.result?.isError ?? false,
  }).toEqual({ status: 200, error: undefined, result: true, isError: false });
});

describe.each([
  ['2025-11-25', {}],
  [MODERN, { 'mcp-protocol-version': MODERN }],
])('revision %s', (_rev, headers) => {
  describe.each(['list_places', 'get_item'])('%s', (tool) => {
    test.each([
      ['an array', []],
      ['a string', 'x'],
      ['a number', 42],
      ['null', null],
    ])('arguments as %s → INVALID_INPUT tool error, no field', async (label, args) => {
      const { reply } = await replyTo({ name: tool, arguments: args }, headers);
      const sc = reply?.result?.structuredContent as { code?: string; field?: unknown } | undefined;
      expect({
        tool,
        label,
        rpcError: reply?.error?.code,
        isError: reply?.result?.isError,
        code: sc?.code,
        field: sc?.field,
      }).toEqual({
        tool,
        label,
        rpcError: undefined,
        isError: true,
        code: 'INVALID_INPUT',
        field: undefined,
      });
    });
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

import { InprocAgent, boot } from '../../support/inproc-mcp';
import type { ItemOut } from '../../support/mcp';

// plan-w3.md, Interface: the search cursor is opaque and bound to its query and filters.
// inferred: a cursor the server did not issue (an issued one with characters added) is INVALID_INPUT
// naming `cursor`, as a cursor reused with other filters is.

let agent: InprocAgent;
let cursor: string;
type Page = { items: ItemOut[]; nextCursor?: string | null };
const ARGS = { query: 'kettle', limit: 1 };

beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  agent = await InprocAgent.connect();
  await agent.ok('add_items', {
    items: [{ name: 'Kettle one' }, { name: 'Kettle two' }, { name: 'Kettle three' }],
  });
  const p1 = await agent.ok<Page>('search_items', ARGS);
  expect(typeof p1.nextCursor).toBe('string');
  cursor = p1.nextCursor as string;
});
afterAll(async () => {
  await agent?.close();
});

test('the issued cursor, unchanged, pages on', async () => {
  const p2 = await agent.ok<Page>('search_items', { ...ARGS, cursor });
  expect(p2.items).toHaveLength(1);
});

test.each([
  ['a base64 character prepended', (c: string) => `A${c}`],
  ['a base64 character appended', (c: string) => `${c}A`],
  ['two base64 characters appended', (c: string) => `${c}AA`],
  ['a non-base64 character prepended', (c: string) => `!${c}`],
  ['a non-base64 character appended', (c: string) => `${c}!`],
  ['padding appended', (c: string) => `${c}=`],
  ['a JSON tail appended', (c: string) => `${c}{"x":1}`],
])('a cursor with %s → INVALID_INPUT naming cursor', async (label, mangle) => {
  const e = await agent.err('search_items', { ...ARGS, cursor: mangle(cursor) });
  expect({ label, code: e.code, field: e.field, named: e.message.includes('cursor') }).toEqual({
    label,
    code: 'INVALID_INPUT',
    field: 'cursor',
    named: true,
  });
});

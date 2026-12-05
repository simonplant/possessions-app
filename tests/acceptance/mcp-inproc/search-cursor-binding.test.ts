import { InprocAgent, boot } from '../../support/inproc-mcp';
import type { ItemOut, PlaceOut } from '../../support/mcp';

// plan-w3.md, Interface: the search cursor is opaque and bound to its query and filters; reused with
// different ones it is INVALID_INPUT naming `cursor`.

let agent: InprocAgent;
let home: PlaceOut;
let cursor: string;

type Page = { items: ItemOut[]; nextCursor?: string | null };

beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  agent = await InprocAgent.connect();
  home = (await agent.ok<{ place: PlaceOut }>('create_place', { kind: 'location', name: 'Home' }))
    .place;
  await agent.ok('add_items', {
    items: [
      { name: 'Lamp one', placeId: home.id, category: 'Lighting' },
      { name: 'Lamp two', placeId: home.id, category: 'Lighting' },
      { name: 'Lamp three', placeId: home.id, category: 'Lighting' },
      { name: 'Chair one', placeId: home.id, category: 'Furniture' },
      { name: 'Chair two', placeId: home.id, category: 'Furniture' },
      { name: 'Chair three', placeId: home.id, category: 'Furniture' },
    ],
  });
  const p1 = await agent.ok<Page>('search_items', { query: 'lamp', limit: 1 });
  expect(typeof p1.nextCursor).toBe('string');
  cursor = p1.nextCursor as string;
});
afterAll(async () => {
  await agent?.close();
});

test('the cursor reused with its own query pages on', async () => {
  const p2 = await agent.ok<Page>('search_items', { query: 'lamp', limit: 1, cursor });
  expect(p2.items).toHaveLength(1);
});

test.each([
  ['a different query', () => ({ query: 'chair' })],
  ['no query', () => ({})],
  ['a placeId added', () => ({ query: 'lamp', placeId: home.id })],
  ['a state added', () => ({ query: 'lamp', state: 'ACTIVE' })],
  ['a category added', () => ({ query: 'lamp', category: 'Lighting' })],
])('the cursor reused with %s → INVALID_INPUT naming cursor', async (label, args) => {
  const e = await agent.err('search_items', { ...args(), limit: 1, cursor });
  expect({ label, code: e.code, field: e.field, named: e.message.includes('cursor') }).toEqual({
    label,
    code: 'INVALID_INPUT',
    field: 'cursor',
    named: true,
  });
});

test('a cursor issued under a placeId, reused without it → INVALID_INPUT naming cursor', async () => {
  const p1 = await agent.ok<Page>('search_items', { placeId: home.id, limit: 1 });
  const e = await agent.err('search_items', { limit: 1, cursor: p1.nextCursor });
  expect({ code: e.code, field: e.field }).toEqual({ code: 'INVALID_INPUT', field: 'cursor' });
});

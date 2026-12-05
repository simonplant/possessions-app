import { InprocAgent, boot } from '../../support/inproc-mcp';
import {
  PDF_B64,
  PNG_B64,
  allHistory,
  contentText,
  seed,
  type ItemDetail,
  type ItemOut,
  type Seed,
  type ToolName,
} from '../../support/mcp';

// R7 batch limits and R9 input errors in process (the e2e tables in tests/acceptance/mcp/r9-errors,
// r7-writes and r6-reads): each bad input is INVALID_INPUT (or the named code) with `field` named in
// the message, the same error in the text content, and nothing written.

let agent: InprocAgent;
let s: Seed;
let bare: string;
beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  agent = await InprocAgent.connect();
  s = await seed(agent, ' inputs');
  bare = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Bare shelf' }] }))
    .items[0].id;
}, 60_000);
afterAll(async () => {
  await agent?.close();
});

const changes = async () => (await allHistory(agent)).length;

type Case = [
  label: string,
  tool: ToolName,
  args: () => Record<string, unknown>,
  code: string,
  field: string | undefined,
];
const cases: Case[] = [
  ['get_item without itemId', 'get_item', () => ({}), 'INVALID_INPUT', 'itemId'],
  ['get_item with a numeric itemId', 'get_item', () => ({ itemId: 42 }), 'INVALID_INPUT', 'itemId'],
  ['get_item with a malformed ID', 'get_item', () => ({ itemId: 'nope' }), 'NOT_FOUND', undefined],
  // inferred: unknown keys are refused, naming the key (r9-errors.test.ts).
  [
    'get_place with an unknown key',
    'get_place',
    () => ({ placeId: s.home.id, color: 'red' }),
    'INVALID_INPUT',
    'color',
  ],
  ['get_place without placeId', 'get_place', () => ({}), 'INVALID_INPUT', 'placeId'],
  ['get_history limit 101', 'get_history', () => ({ limit: 101 }), 'INVALID_INPUT', 'limit'],
  // inferred: get_history's limit has search_items' 1–100 bounds.
  ['get_history limit 0', 'get_history', () => ({ limit: 0 }), 'INVALID_INPUT', 'limit'],
  ['search_items limit 101', 'search_items', () => ({ limit: 101 }), 'INVALID_INPUT', 'limit'],
  [
    'search_items state BROKEN',
    'search_items',
    () => ({ state: 'BROKEN' }),
    'INVALID_INPUT',
    'state',
  ],
  [
    'search_items response_format verbose',
    'search_items',
    () => ({ response_format: 'verbose' }),
    'INVALID_INPUT',
    'response_format',
  ],
  [
    'create_place area without parentId',
    'create_place',
    () => ({ kind: 'area', name: 'Floating' }),
    'INVALID_INPUT',
    'parentId',
  ],
  [
    'create_place container without parentId',
    'create_place',
    () => ({ kind: 'container', name: 'Floating' }),
    'INVALID_INPUT',
    'parentId',
  ],
  [
    'create_place empty name',
    'create_place',
    () => ({ kind: 'location', name: '' }),
    'INVALID_INPUT',
    'name',
  ],
  [
    'add_items 51 items',
    'add_items',
    () => ({ items: Array.from({ length: 51 }, (_, i) => ({ name: `Nail ${i}` })) }),
    'INVALID_INPUT',
    'items',
  ],
  [
    'add_items one empty name',
    'add_items',
    () => ({ items: [{ name: 'Good' }, { name: '' }, { name: 'Also good' }] }),
    'INVALID_INPUT',
    'items.1.name',
  ],
  [
    'add_items one unknown placeId',
    'add_items',
    () => ({
      items: [
        { name: 'A', placeId: s.bin3.id },
        { name: 'B', placeId: crypto.randomUUID() },
      ],
    }),
    'NOT_FOUND',
    undefined,
  ],
  [
    'update_item nothing to change',
    'update_item',
    () => ({ itemId: s.drill.id }),
    'INVALID_INPUT',
    undefined,
  ],
  [
    'update_item a placeId',
    'update_item',
    () => ({ itemId: s.drill.id, placeId: s.cabin.id }),
    'INVALID_INPUT',
    undefined,
  ],
  [
    'update_item a state',
    'update_item',
    () => ({ itemId: s.drill.id, state: 'SOLD' }),
    'INVALID_INPUT',
    undefined,
  ],
  [
    'set_item_state impossible dueDate',
    'set_item_state',
    () => ({ itemId: s.drill.id, state: 'LOANED', dueDate: '2027-02-30' }),
    'INVALID_INPUT',
    'dueDate',
  ],
  [
    'move_items 101 IDs',
    'move_items',
    () => ({
      itemIds: Array.from({ length: 101 }, () => crypto.randomUUID()),
      toPlaceId: s.cabin.id,
    }),
    'INVALID_INPUT',
    'itemIds',
  ],
  [
    'move_items to an unknown place',
    'move_items',
    () => ({ itemIds: [s.drill.id], toPlaceId: crypto.randomUUID() }),
    'NOT_FOUND',
    undefined,
  ],
  [
    'attach_file bytes that do not match mimeType',
    'attach_file',
    () => ({ itemId: bare, kind: 'photo', base64: PDF_B64, mimeType: 'image/png' }),
    'INVALID_INPUT',
    undefined,
  ],
  [
    'attach_file a PDF as a photo',
    'attach_file',
    () => ({ itemId: bare, kind: 'photo', base64: PDF_B64, mimeType: 'application/pdf' }),
    'INVALID_INPUT',
    undefined,
  ],
  [
    'attach_file neither url nor base64',
    'attach_file',
    () => ({ itemId: bare, kind: 'photo' }),
    'INVALID_INPUT',
    undefined,
  ],
  [
    'attach_file an unknown kind',
    'attach_file',
    () => ({ itemId: bare, kind: 'selfie', base64: PNG_B64, mimeType: 'image/png' }),
    'INVALID_INPUT',
    'kind',
  ],
  ...[
    'https://127.0.0.1/photo.png',
    'https://localhost/photo.png',
    'https://10.0.0.8/photo.png',
    'https://169.254.169.254/latest/meta-data',
    'https://[::1]/photo.png',
    'http://example.com/photo.png',
    'ftp://example.com/photo.png',
  ].map((url): Case => [
    `attach_file url ${url}`,
    'attach_file',
    () => ({ itemId: bare, kind: 'photo', url }),
    'INVALID_INPUT',
    undefined,
  ]),
  [
    'delete_place with contents',
    'delete_place',
    () => ({ placeId: s.home.id }),
    'CONFLICT',
    undefined,
  ],
  [
    'undo_change unknown change',
    'undo_change',
    () => ({ changeId: crypto.randomUUID() }),
    'NOT_FOUND',
    undefined,
  ],
];

describe('R7 R9 input errors change nothing', () => {
  test.each(cases)('%s → %s', async (label, tool, args, code, field) => {
    const before = await changes();
    const e = await agent.err(tool, args());
    expect({ label, code: e.code }).toEqual({ label, code });
    expect(e.message.length).toBeGreaterThan(0);
    if (field !== undefined) {
      expect({ label, field: e.field, named: e.message.includes(field) }).toEqual({
        label,
        field,
        named: true,
      });
    }
    const text = contentText(e.raw);
    expect({ label, code: text.includes(e.code), message: text.includes(e.message) }).toEqual({
      label,
      code: true,
      message: true,
    });
    expect({ label, changes: await changes() }).toEqual({ label, changes: before });
  });

  test('R7 refused attachments left the item without files', async () => {
    const item = await agent.ok<ItemDetail>('get_item', { itemId: bare });
    expect([...item.photos, ...item.documents]).toEqual([]);
  });
});

describe('R7 batch limits at their edge', () => {
  test('R7 add_items with 50 items is one change', async () => {
    const before = await changes();
    const res = await agent.ok<{ changeId: string; items: ItemOut[] }>('add_items', {
      items: Array.from({ length: 50 }, (_, i) => ({ name: `Screw ${i}`, placeId: s.bin3.id })),
    });
    expect(res.items).toHaveLength(50);
    expect(await changes()).toBe(before + 1);
  });

  test('R7 move_items with 100 items is one change', async () => {
    const ids: string[] = [];
    for (let b = 0; b < 2; b++) {
      const { items } = await agent.ok<{ items: ItemOut[] }>('add_items', {
        items: Array.from({ length: 50 }, (_, i) => ({ name: `Washer ${b}-${i}` })),
      });
      ids.push(...items.map((i) => i.id));
    }
    const before = await changes();
    const res = await agent.ok<{ items: ItemOut[] }>('move_items', {
      itemIds: ids,
      toPlaceId: s.cabin.id,
    });
    expect(res.items).toHaveLength(100);
    expect(res.items.every((i) => i.placeId === s.cabin.id)).toBe(true);
    expect(await changes()).toBe(before + 1);
  });

  test('R7 a 10 MB + 1 base64 file → INVALID_INPUT; nothing attached', async () => {
    const big = Buffer.alloc(10 * 1024 * 1024 + 1);
    Buffer.from(PDF_B64, 'base64').copy(big);
    const e = await agent.err('attach_file', {
      itemId: bare,
      kind: 'manual',
      base64: big.toString('base64'),
      mimeType: 'application/pdf',
    });
    expect(e.code).toBe('INVALID_INPUT');
    const item = await agent.ok<ItemDetail>('get_item', { itemId: bare });
    expect(item.documents).toEqual([]);
  });
});

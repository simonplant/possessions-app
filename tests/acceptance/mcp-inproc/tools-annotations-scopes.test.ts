import { startFakeAnthropic, type FakeAnthropic } from '../../support/fake-anthropic';
import { InprocAgent, boot } from '../../support/inproc-mcp';
import {
  ALL_TOOLS,
  ANNOTATIONS,
  LINK_READ_TOOLS,
  LINK_WRITE_TOOLS,
  PNG_B64,
  READ_TOOLS,
  WRITE_TOOLS,
  seed,
  type Seed,
  type ToolName,
} from '../../support/mcp';

// CONTRACT, Tools: all four annotations per the table, read in process from tools/list.
// R2a: `inventory:read` permits the read tools (R6) and `analyze_photo`, which writes nothing
// (plan-w3.md, Errors); the write tools need `inventory:write`. The list is the same for every scope.

let fake: FakeAnthropic;
let owner: InprocAgent;
let reader: InprocAgent;
let s: Seed;
let change: string;

beforeAll(async () => {
  fake = await startFakeAnthropic();
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
    ANTHROPIC_API_KEY: 'fake-key',
    ANTHROPIC_BASE_URL: fake.url,
  });
  owner = await InprocAgent.connect();
  reader = await InprocAgent.connect({ userId: owner.userId, scope: 'read' });
  s = await seed(owner, ' ann');
  change = (
    await owner.ok<{ changeId: string }>('update_item', { itemId: s.drill.id, quantity: 2 })
  ).changeId;
});
afterAll(async () => {
  await owner?.close();
  await reader?.close();
  await fake?.close();
});

test.each([...ALL_TOOLS])('%s: annotations equal CONTRACT', async (name) => {
  const t = (await reader.listTools()).find((x) => x.name === name);
  expect({
    name,
    annotations: {
      readOnlyHint: t?.annotations?.readOnlyHint,
      destructiveHint: t?.annotations?.destructiveHint,
      idempotentHint: t?.annotations?.idempotentHint,
      openWorldHint: t?.annotations?.openWorldHint,
    },
  }).toEqual({ name, annotations: ANNOTATIONS[name] });
});

test('a read key lists all twenty tools', async () => {
  expect((await reader.listTools()).map((t) => t.name).sort()).toEqual([...ALL_TOOLS].sort());
});

const outcomes = async (tools: readonly ToolName[]) => {
  const ran: string[] = [];
  const forbidden: string[] = [];
  for (const tool of tools) {
    const r = await reader.call(tool, args()[tool]);
    const code = (r.structuredContent as { code?: string } | undefined)?.code;
    if (!r.isError) ran.push(tool);
    else if (code === 'FORBIDDEN') forbidden.push(tool);
    else throw new Error(`${tool} with a read key: ${JSON.stringify(r.structuredContent)}`);
  }
  return { ran: ran.sort(), forbidden: forbidden.sort() };
};

test('a read key: the six R6 read tools run; the ten R7 write tools → FORBIDDEN', async () => {
  expect(await outcomes([...READ_TOOLS, ...WRITE_TOOLS])).toEqual({
    ran: [...READ_TOOLS].sort(),
    forbidden: [...WRITE_TOOLS].sort(),
  });
});

// plan-w6.md, MCP tools: get_view_link and list_captures are read; create_capture_link is write (R17).
test('R16 R17 a read key: get_view_link and list_captures run; create_capture_link → FORBIDDEN', async () => {
  expect(await outcomes([...LINK_READ_TOOLS, ...LINK_WRITE_TOOLS])).toEqual({
    ran: [...LINK_READ_TOOLS].sort(),
    forbidden: [...LINK_WRITE_TOOLS].sort(),
  });
});

test('a read key: analyze_photo runs, returns the vision candidates, writes nothing', async () => {
  await fetch(`${fake.url}/__fake/reset`, { method: 'POST' });
  await fetch(`${fake.url}/__fake/replies`, {
    method: 'POST',
    body: JSON.stringify({ text: JSON.stringify([{ name: 'Mug', confidence: 0.5 }]) }),
  });
  const changes = async () =>
    (await reader.ok<{ changes: unknown[] }>('get_history', { limit: 100 })).changes.length;
  const before = await changes();
  const r = await reader.call('analyze_photo', args().analyze_photo);
  const sc = r.structuredContent as { code?: string; candidates?: { name: string }[] };
  const vision = (await (await fetch(`${fake.url}/__fake/requests`)).json()) as unknown[];
  expect({
    isError: r.isError ?? false,
    code: sc.code,
    names: sc.candidates?.map((c) => c.name),
    vision: vision.length,
    changes: await changes(),
  }).toEqual({ isError: false, code: undefined, names: ['Mug'], vision: 1, changes: before });
});

function args(): Record<ToolName, Record<string, unknown>> {
  return {
    search_items: { query: 'Drill' },
    get_item: { itemId: s.drill.id },
    list_places: {},
    get_place: { placeId: s.home.id },
    get_history: {},
    inventory_summary: {},
    create_place: { kind: 'location', name: 'Nope' },
    update_place: { placeId: s.cabin.id, name: 'Nope' },
    delete_place: { placeId: s.cabin.id },
    add_items: { items: [{ name: 'Nope' }] },
    update_item: { itemId: s.drill.id, name: 'Nope' },
    move_items: { itemIds: [s.drill.id], toPlaceId: s.office.id },
    set_item_state: { itemId: s.drill.id, state: 'SOLD' },
    delete_item: { itemId: s.lamp.id },
    attach_file: { itemId: s.drill.id, kind: 'photo', base64: PNG_B64, mimeType: 'image/png' },
    undo_change: { changeId: change },
    analyze_photo: { base64: PNG_B64 },
    get_view_link: { view: 'place', id: s.home.id },
    list_captures: { placeId: s.bin3.id },
    create_capture_link: { itemId: s.drill.id },
  };
}

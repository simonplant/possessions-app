import { startFakeAnthropic, type FakeAnthropic } from '../../support/fake-anthropic';
import { InprocAgent, boot } from '../../support/inproc-mcp';
import {
  ALL_TOOLS,
  ANNOTATIONS,
  PNG_B64,
  READ_TOOLS,
  WRITE_TOOLS,
  seed,
  type Seed,
  type ToolName,
} from '../../support/mcp';

// CONTRACT, Tools: all four annotations per the table, read in process from tools/list.
// R2a: `inventory:read` permits the read tools (R6); every other tool needs `inventory:write`. The
// list is the same for every scope; the calls are what a read key is refused.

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

test('a read key lists all seventeen tools', async () => {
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

// inferred: R2a "inventory:read permits read tools" and R6 names the read tools; analyze_photo is not
// one (CONTRACT gives it readOnlyHint false), so a key holding only inventory:read is refused it.
test('a read key: analyze_photo → FORBIDDEN; no vision call', async () => {
  await fetch(`${fake.url}/__fake/reset`, { method: 'POST' });
  await fetch(`${fake.url}/__fake/replies`, {
    method: 'POST',
    body: JSON.stringify({ text: JSON.stringify([{ name: 'Mug', confidence: 0.5 }]) }),
  });
  const result = await outcomes(['analyze_photo']);
  const vision = (await (await fetch(`${fake.url}/__fake/requests`)).json()) as unknown[];
  expect({ ...result, vision: vision.length }).toEqual({
    ran: [],
    forbidden: ['analyze_photo'],
    vision: 0,
  });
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
  };
}

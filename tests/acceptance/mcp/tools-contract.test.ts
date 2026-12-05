import { Session } from '../../support/client';
import { ALL_TOOLS, ANNOTATIONS, Agent } from '../../support/mcp';

// CONTRACT "Tools" (R6–R8): every tool has a title, an input schema, an outputSchema and all four
// annotations set explicitly per the table; tools are listed in a fixed order regardless of scopes.

let owner: Session;
let agent: Agent;
beforeAll(async () => {
  owner = await Session.newUser();
  agent = await Agent.connect(owner);
});
afterAll(async () => {
  await agent?.close();
});

describe('R6 R7 R8 tool definitions', () => {
  test('R6 R7 R8 exactly the seventeen tools', async () => {
    expect((await agent.listTools()).map((t) => t.name).sort()).toEqual([...ALL_TOOLS].sort());
  });

  test.each([...ALL_TOOLS])(
    'R6 R7 R8 %s: title, object input and output schemas, four explicit annotations',
    async (name) => {
      const t = (await agent.listTools()).find((x) => x.name === name);
      expect({
        name,
        title: typeof t?.title === 'string' && t.title.length > 0,
        inputSchema: t?.inputSchema?.type,
        outputSchema: t?.outputSchema?.type,
        annotations: {
          readOnlyHint: t?.annotations?.readOnlyHint,
          destructiveHint: t?.annotations?.destructiveHint,
          idempotentHint: t?.annotations?.idempotentHint,
          openWorldHint: t?.annotations?.openWorldHint,
        },
      }).toEqual({
        name,
        title: true,
        inputSchema: 'object',
        outputSchema: 'object',
        annotations: ANNOTATIONS[name],
      });
    }
  );

  test('R2a R6 the tool list is the same, in the same order, for read, write and read_write keys', async () => {
    const lists: string[][] = [];
    for (const scope of ['read', 'write', 'read_write'] as const) {
      const a = await Agent.connect(owner, { scope });
      lists.push((await a.listTools()).map((t) => t.name));
      lists.push((await a.listTools()).map((t) => t.name));
      await a.close();
    }
    for (const l of lists) expect(l).toEqual(lists[0]);
  });
});

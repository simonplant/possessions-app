import { Session, fakeAnthropic } from '../../support/client';
import { Agent, PNG_B64, allHistory, normalize, seed, type Seed } from '../../support/mcp';
import type { Progress } from '@modelcontextprotocol/client';

// R8: analyze_photo returns the vision reply's candidates, writes nothing, reports increasing progress
// when the client sends a progressToken, and maps a failed vision call to UPSTREAM_ERROR.

type Candidate = {
  name: string;
  category: string;
  description: string;
  estimatedValue: number;
  confidence: number;
};

let agent: Agent;
let s: Seed;
beforeAll(async () => {
  agent = await Agent.connect(await Session.newUser());
  s = await seed(agent, ' r8');
});
afterAll(async () => {
  await agent?.close();
});

const reply = JSON.stringify([
  {
    name: 'Cordless drill',
    category: 'Tools',
    description: '18V, two batteries',
    estimatedValue: 120,
    confidence: 0.9,
  },
  {
    name: 'Tape measure',
    category: 'Tools',
    description: '25 ft',
    estimatedValue: 12,
    confidence: 0.7,
  },
]);

const state = async () => ({
  tree: normalize(await agent.ok('list_places', {})),
  drill: normalize(await agent.ok('get_item', { itemId: s.drill.id })),
  history: (await allHistory(agent)).map((c) => c.changeId),
});

describe('R8 analyze_photo', () => {
  test('R8 base64 photo → the fake vision reply as candidates; the image reaches the model; nothing written', async () => {
    const before = await state();
    await fakeAnthropic.reply(reply);
    // inferred: `base64` alone is a complete input (CONTRACT lists url, base64 or captureId).
    const res = await agent.ok<{ candidates: Candidate[] }>('analyze_photo', { base64: PNG_B64 });
    expect(res.candidates).toEqual([
      expect.objectContaining({
        name: 'Cordless drill',
        category: 'Tools',
        estimatedValue: 120,
        confidence: 0.9,
      }),
      expect.objectContaining({
        name: 'Tape measure',
        category: 'Tools',
        estimatedValue: 12,
        confidence: 0.7,
      }),
    ]);
    for (const c of res.candidates) {
      expect(Object.keys(c).sort()).toEqual([
        'category',
        'confidence',
        'description',
        'estimatedValue',
        'name',
      ]);
      expect(typeof c.description).toBe('string');
    }
    const [sent] = (await fakeAnthropic.requests()).slice(-1) as Array<{
      messages: Array<{ content: Array<{ type: string; source?: { data: string } }> }>;
    }>;
    expect(sent.messages[0].content.find((c) => c.type === 'image')?.source?.data).toBe(PNG_B64);
    expect(await state()).toEqual(before);
  });

  test('R8 with a progressToken, increasing progress arrives before the result', async () => {
    await fakeAnthropic.reply(reply);
    const progress: Progress[] = [];
    const { result } = await agent.call(
      'analyze_photo',
      { base64: PNG_B64 },
      { onprogress: (p) => progress.push(p) }
    );
    // Counted when the result resolves: only notifications that arrived before it.
    const beforeResult = progress.length;
    expect(result.isError ?? false).toBe(false);
    // Fetched, sent to vision, parsed (plan-w3.md, Progress).
    expect(beforeResult).toBeGreaterThanOrEqual(3);
    const values = progress.map((p) => p.progress);
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
  });

  test('R8 R9 the vision API failing → UPSTREAM_ERROR; nothing written', async () => {
    const before = await state();
    await fetch(`${process.env.FAKE_ANTHROPIC_URL}/__fake/reset`, { method: 'POST' });
    // No reply queued: the fake answers 500.
    const e = await agent.err('analyze_photo', { base64: PNG_B64 });
    expect(e.code).toBe('UPSTREAM_ERROR');
    expect(await state()).toEqual(before);
  });

  test('R8 R20 a refused url → INVALID_INPUT, and no vision call is made', async () => {
    await fetch(`${process.env.FAKE_ANTHROPIC_URL}/__fake/reset`, { method: 'POST' });
    const e = await agent.err('analyze_photo', { url: 'https://192.168.1.10/cam.jpg' });
    expect(e.code).toBe('INVALID_INPUT');
    expect(await fakeAnthropic.requests()).toEqual([]);
  });

  // inferred: with captures not yet built (W6), an unknown captureId is NOT_FOUND per R2.
  test('R8 R2 a captureId that does not exist → NOT_FOUND, and no vision call is made', async () => {
    await fetch(`${process.env.FAKE_ANTHROPIC_URL}/__fake/reset`, { method: 'POST' });
    const e = await agent.err('analyze_photo', { captureId: crypto.randomUUID() });
    expect(e.code).toBe('NOT_FOUND');
    expect(await fakeAnthropic.requests()).toEqual([]);
  });
});

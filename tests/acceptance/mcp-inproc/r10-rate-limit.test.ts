import { like, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { rateLimits } from '@/db/schema/rate-limits';
import { InprocAgent, boot } from '../../support/inproc-mcp';
import type { CallToolResult } from '@modelcontextprotocol/client';

// R10: every tools/call takes one unit from a fixed one-minute window per principal, counted in
// Postgres (rate_limits); above MCP_RATE_LIMIT_PER_MINUTE the tool returns RATE_LIMITED with
// retryAfterSeconds = seconds to the window's end, ≥ 1. Other principals are unaffected.

const LIMIT = 3;
beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: String(LIMIT),
  });
});

const summary = (a: InprocAgent) => a.call('inventory_summary', {});
type Limited = { code?: string; retryAfterSeconds?: number; message?: string };

/** LIMIT + 1 calls on a fresh key; a run straddling a minute boundary retries once. */
async function overrun(userId?: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const a = await InprocAgent.connect({ userId, scope: 'read' });
    const results: CallToolResult[] = [];
    for (let i = 0; i <= LIMIT; i++) results.push(await summary(a));
    const at = Date.now();
    if (results[LIMIT].isError || attempt === 1) return { a, results, at };
    await a.close();
  }
  throw new Error('unreachable');
}

// inferred: the rate_limits key names the principal, so it contains the API key id.
const rowsFor = (keyId: string) =>
  db
    .select()
    .from(rateLimits)
    .where(like(rateLimits.key, sql`${'%' + keyId + '%'}`));

describe('R10 per-principal limit', () => {
  test('R10 calls up to the limit succeed; the next is RATE_LIMITED with retryAfterSeconds to the window end', async () => {
    const { a, results, at } = await overrun();
    expect(results.slice(0, LIMIT).map((r) => r.isError ?? false)).toEqual(
      Array(LIMIT).fill(false)
    );
    const e = results[LIMIT].structuredContent as Limited;
    expect({ isError: results[LIMIT].isError, code: e.code }).toEqual({
      isError: true,
      code: 'RATE_LIMITED',
    });
    expect(typeof e.retryAfterSeconds).toBe('number');

    const rows = await rowsFor(a.key.id);
    expect(rows).toHaveLength(1);
    // Counted in Postgres: every call, the refused one included, is one unit.
    expect(rows[0].count).toBeGreaterThanOrEqual(LIMIT + 1);
    const windowEnd = rows[0].windowStart.getTime() + 60_000;
    const expected = Math.max(1, Math.ceil((windowEnd - at) / 1000));
    expect(e.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(e.retryAfterSeconds).toBeLessThanOrEqual(60);
    expect(Math.abs((e.retryAfterSeconds ?? 0) - expected)).toBeLessThanOrEqual(2);
    // The window is a fixed minute.
    expect(rows[0].windowStart.getTime() % 60_000).toBe(0);

    // Still limited on the next call.
    expect(((await summary(a)).structuredContent as Limited).code).toBe('RATE_LIMITED');
    await a.close();
  });

  test('R10 another key of the same user, and another user, are unaffected', async () => {
    const { a } = await overrun();
    const sameUser = await InprocAgent.connect({ userId: a.userId, scope: 'read' });
    const otherUser = await InprocAgent.connect({ scope: 'read' });
    expect((await summary(sameUser)).isError ?? false).toBe(false);
    expect((await summary(otherUser)).isError ?? false).toBe(false);
    for (const x of [a, sameUser, otherUser]) await x.close();
  });

  test('R10 the count lives in Postgres: a window already at the limit refuses the first call of a new client', async () => {
    const a = await InprocAgent.connect({ scope: 'read' });
    expect((await summary(a)).isError ?? false).toBe(false);
    const [row] = await rowsFor(a.key.id);
    expect(row.count).toBe(1);
    await db
      .update(rateLimits)
      .set({ count: LIMIT })
      .where(like(rateLimits.key, sql`${'%' + a.key.id + '%'}`));
    const again = await InprocAgent.connect({ key: a.key, userId: a.userId });
    const r = await summary(again);
    // A run straddling a minute boundary lands in a fresh window instead.
    const [now] = await rowsFor(a.key.id).then((rs) =>
      rs.sort((x, y) => y.windowStart.getTime() - x.windowStart.getTime())
    );
    if (now.windowStart.getTime() === row.windowStart.getTime()) {
      expect((r.structuredContent as Limited).code).toBe('RATE_LIMITED');
    }
    await a.close();
    await again.close();
  });

  test('R10 listing tools does not consume the budget', async () => {
    const a = await InprocAgent.connect({ scope: 'read' });
    for (let i = 0; i < LIMIT + 2; i++) await a.listTools();
    expect((await summary(a)).isError ?? false).toBe(false);
    await a.close();
  });

  test('R10 a refused call is still a valid tool result: its text carries the code', async () => {
    const { a, results } = await overrun();
    const text = results[LIMIT].content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');
    expect(text).toContain('RATE_LIMITED');
    await a.close();
  });
});

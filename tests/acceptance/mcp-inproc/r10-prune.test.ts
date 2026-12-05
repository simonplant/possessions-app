import { eq, inArray } from 'drizzle-orm';
import { db } from '@/db/client';
import { rateLimits } from '@/db/schema/rate-limits';
import { InprocAgent, boot } from '../../support/inproc-mcp';

// R10 retention (plan-w3.md, Schema): rows older than an hour are deleted by a tools/call one time in
// a hundred. 3 000 calls make a missed prune vanishingly unlikely whether the 1-in-100 is random or
// counted; a row younger than an hour survives them.

beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
});

const minute = (msAgo: number) => new Date(Math.floor((Date.now() - msAgo) / 60_000) * 60_000);

test('R10 a window row older than an hour is pruned by later calls; a 58-minute-old row is kept', async () => {
  const tag = crypto.randomUUID();
  const oldKey = `prune-probe-old-${tag}`;
  const youngKey = `prune-probe-young-${tag}`;
  await db.insert(rateLimits).values([
    { key: oldKey, windowStart: minute(62 * 60_000), count: 1 },
    { key: youngKey, windowStart: minute(58 * 60_000), count: 1 },
  ]);
  const exists = async (key: string) =>
    (await db.select().from(rateLimits).where(eq(rateLimits.key, key))).length > 0;

  const a = await InprocAgent.connect({ scope: 'read' });
  let calls = 0;
  while (calls < 3000 && (await exists(oldKey))) {
    for (let i = 0; i < 50; i++) await a.call('inventory_summary', {});
    calls += 50;
  }
  await a.close();
  const left = await db
    .select({ key: rateLimits.key })
    .from(rateLimits)
    .where(inArray(rateLimits.key, [oldKey, youngKey]));
  expect(left.map((r) => r.key)).toEqual([youngKey]);
  await db.delete(rateLimits).where(eq(rateLimits.key, youngKey));
}, 180_000);

import { like, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { rateLimits } from '@/db/schema/rate-limits';
import { InprocAgent } from './inproc-mcp';

// inferred: the rate_limits key names the principal, so it contains the API key id.
export const rowsFor = (keyId: string) =>
  db
    .select()
    .from(rateLimits)
    .where(like(rateLimits.key, sql`${'%' + keyId + '%'}`));

const limited = (r: Awaited<ReturnType<InprocAgent['call']>>) =>
  (r.structuredContent as { code?: string } | undefined)?.code === 'RATE_LIMITED';

/**
 * Where the effective per-minute limit sits: one call opens the window, its row is set to `limit - 1`,
 * then the `limit`-th call must pass and the next be RATE_LIMITED. A run straddling a minute boundary
 * lands in a fresh window, so it retries on a fresh key.
 */
export async function probeLimit(limit: number) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const a = await InprocAgent.connect({ scope: 'read' });
    const call = () => a.call('inventory_summary', {});
    await call();
    const [row] = await rowsFor(a.key.id);
    await db
      .update(rateLimits)
      .set({ count: limit - 1 })
      .where(like(rateLimits.key, sql`${'%' + a.key.id + '%'}`));
    const atLimit = await call();
    const over = await call();
    const windows = new Set((await rowsFor(a.key.id)).map((r) => r.windowStart.getTime()));
    await a.close();
    if (windows.size === 1 && windows.has(row.windowStart.getTime())) {
      return { atLimit: limited(atLimit), over: limited(over) };
    }
  }
  throw new Error('three runs straddled a minute boundary');
}

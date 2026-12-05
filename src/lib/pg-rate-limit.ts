import { lt, sql } from 'drizzle-orm';
import { db as defaultDb, type Database } from '@/db/client';
import { rateLimits } from '@/db/schema/rate-limits';
import { now as clockNow } from '@/lib/clock';

/** R10: a fixed one-minute window per key, counted in Postgres. */
export const WINDOW_MS = 60_000;
const RETAIN_MS = 60 * 60_000;
const PRUNE_ODDS = 0.01;

export type RateLimitOutcome = { allowed: boolean; count: number; retryAfterSeconds: number };

export type RateLimitDeps = { db?: Database; now?: () => Date; random?: () => number };

/** Counts one call for `key` in the current window; allowed while the count is at most `limit`. */
export async function consumeRateLimit(
  key: string,
  limit: number,
  deps: RateLimitDeps = {}
): Promise<RateLimitOutcome> {
  const db = deps.db ?? defaultDb;
  const at = (deps.now ?? clockNow)().getTime();
  const windowStart = new Date(at - (at % WINDOW_MS));
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  if ((deps.random ?? Math.random)() < PRUNE_ODDS) {
    await db.delete(rateLimits).where(lt(rateLimits.windowStart, new Date(at - RETAIN_MS)));
  }
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowStart.getTime() + WINDOW_MS - at) / 1000)
  );
  return { allowed: row.count <= limit, count: row.count, retryAfterSeconds };
}

/** MCP_RATE_LIMIT_PER_MINUTE, default 120. */
export function mcpRateLimitPerMinute(): number {
  const n = Number(process.env.MCP_RATE_LIMIT_PER_MINUTE);
  return Number.isInteger(n) && n > 0 ? n : 120;
}

import { integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

/** R10: calls per key per fixed window, counted in Postgres so every server process shares the budget. */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: integer('count').notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })]
);

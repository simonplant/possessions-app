import { pgTable, text, timestamp, uuid, varchar, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { areas } from './areas';

/** A movable unit (box, bin) inside an area. Written only through src/domain. */
export const containers = pgTable(
  'containers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    areaId: uuid('area_id')
      .notNull()
      .references(() => areas.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    label: text('label'),
    deletedAt: timestamp('deleted_at'),
    lastChangeId: uuid('last_change_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('containers_user_id_idx').on(t.userId),
    index('containers_area_id_idx').on(t.areaId),
  ]
);

export type Container = typeof containers.$inferSelect;
export type NewContainer = typeof containers.$inferInsert;

import { pgTable, text, timestamp, uuid, varchar, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { locations } from './locations';

/** A fixed area (room, zone) within a location. Written only through src/domain. */
export const areas = pgTable(
  'areas',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    deletedAt: timestamp('deleted_at'),
    lastChangeId: uuid('last_change_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('areas_user_id_idx').on(t.userId),
    index('areas_location_id_idx').on(t.locationId),
  ]
);

export type Area = typeof areas.$inferSelect;
export type NewArea = typeof areas.$inferInsert;

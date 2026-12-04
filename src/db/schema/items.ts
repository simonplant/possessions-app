import { sql } from 'drizzle-orm';
import {
  pgTable,
  uuid,
  text,
  varchar,
  numeric,
  timestamp,
  date,
  integer,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { locations } from './locations';
import { areas } from './areas';
import { containers } from './containers';

/** The six R7 states. */
export const ItemState = {
  ACTIVE: 'ACTIVE',
  LOANED: 'LOANED',
  SOLD: 'SOLD',
  DONATED: 'DONATED',
  DISPOSED: 'DISPOSED',
  UNKNOWN: 'UNKNOWN',
} as const;

export type ItemState = (typeof ItemState)[keyof typeof ItemState];

/**
 * Written only through src/domain. The three place columns are derived: an item in a container
 * carries the container's area and location; an item in an area carries its location.
 */
export const items = pgTable(
  'items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    category: varchar('category', { length: 100 }),
    quantity: integer('quantity').notNull().default(1),
    value: numeric('value', { precision: 12, scale: 2 }),
    purchaseDate: date('purchase_date'),
    notes: text('notes'),
    state: varchar('state', { length: 20 }).$type<ItemState>().notNull().default('ACTIVE'),
    stateNote: text('state_note'),
    counterparty: text('counterparty'),
    dueDate: date('due_date'),
    currentLocationId: uuid('current_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),
    currentAreaId: uuid('current_area_id').references(() => areas.id, { onDelete: 'set null' }),
    currentContainerId: uuid('current_container_id').references(() => containers.id, {
      onDelete: 'set null',
    }),
    deletedAt: timestamp('deleted_at'),
    lastChangeId: uuid('last_change_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('items_user_id_idx').on(t.userId),
    index('items_location_id_idx').on(t.currentLocationId),
    index('items_area_id_idx').on(t.currentAreaId),
    index('items_container_id_idx').on(t.currentContainerId),
    index('items_user_state_idx').on(t.userId, t.state),
    check(
      'items_state_check',
      sql`${t.state} in ('ACTIVE', 'LOANED', 'SOLD', 'DONATED', 'DISPOSED', 'UNKNOWN')`
    ),
    check('items_quantity_check', sql`${t.quantity} >= 1`),
  ]
);

export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;

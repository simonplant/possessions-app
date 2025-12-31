import { pgTable, uuid, text as pgText, varchar, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

export const storageUnits = pgTable('storage_units', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: pgText('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  address: text('address'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const boxes = pgTable('boxes', {
  id: uuid('id').defaultRandom().primaryKey(),
  storageUnitId: uuid('storage_unit_id').notNull().references(() => storageUnits.id, { onDelete: 'cascade' }),
  boxNumber: varchar('box_number', { length: 50 }).notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

import { pgTable, uuid, text as pgText, varchar, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

export const homes = pgTable('homes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: pgText('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  address: text('address'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rooms = pgTable('rooms', {
  id: uuid('id').defaultRandom().primaryKey(),
  homeId: uuid('home_id').notNull().references(() => homes.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

import { pgTable, uuid, text as pgText, varchar, text, numeric, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';
import { rooms } from './homes';
import { boxes } from './storage';

// Item status enum
export type ItemStatus = 'in_home' | 'in_storage' | 'packed' | 'in_transit' | 'unpacked' | 'to_sell' | 'sold' | 'donated';

export const items = pgTable('items', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: pgText('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),

  // Basic info
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  category: varchar('category', { length: 100 }),
  subCategory: varchar('sub_category', { length: 100 }),

  // Location tracking
  roomId: uuid('room_id').references(() => rooms.id, { onDelete: 'set null' }),
  boxId: uuid('box_id').references(() => boxes.id, { onDelete: 'set null' }),
  customLocation: text('custom_location'),

  // Item details
  status: varchar('status', { length: 50 }).$type<ItemStatus>().notNull().default('in_home'),
  quantity: numeric('quantity').default('1'),
  value: numeric('value', { precision: 10, scale: 2 }),

  // Physical attributes
  dimensions: jsonb('dimensions').$type<{ length?: number; width?: number; height?: number; unit?: string }>(),
  weight: jsonb('weight').$type<{ value?: number; unit?: string }>(),

  // Media and AI data
  images: jsonb('images').$type<string[]>().default([]),
  aiExtractedData: jsonb('ai_extracted_data').$type<Record<string, any>>(),

  // Moving and destination
  destination: text('destination'),
  notes: text('notes'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

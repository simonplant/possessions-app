import { sql } from 'drizzle-orm';
import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  varchar,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { items } from './items';

export const FILE_KINDS = ['photo', 'receipt', 'warranty', 'manual', 'other'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

/** Photos and documents attached to an item. Bytes live in storage under `storageKey`. */
export const itemFiles = pgTable(
  'item_files',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    kind: varchar('kind', { length: 20 }).$type<FileKind>().notNull(),
    storageKey: text('storage_key').notNull(),
    thumbnailKey: text('thumbnail_key'),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    size: integer('size').notNull(),
    sha256: varchar('sha256', { length: 64 }).notNull(),
    filename: varchar('filename', { length: 255 }),
    deletedAt: timestamp('deleted_at'),
    lastChangeId: uuid('last_change_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('item_files_item_id_idx').on(t.itemId),
    index('item_files_user_id_idx').on(t.userId),
    check(
      'item_files_kind_check',
      sql`${t.kind} in ('photo', 'receipt', 'warranty', 'manual', 'other')`
    ),
  ]
);

export type ItemFileRow = typeof itemFiles.$inferSelect;

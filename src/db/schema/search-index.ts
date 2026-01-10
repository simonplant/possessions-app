import {
  pgTable,
  uuid,
  text,
  timestamp,
  index,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { items } from './items';

/**
 * Search Index Table
 *
 * Stores pre-computed search text for fast full-text search indexing.
 * Combined text from item name, category, notes, and location name.
 *
 * DATA-008: Search indexing - Fast full-text search
 */
export const searchIndex = pgTable(
  'search_index',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .unique()
      .references(() => items.id, { onDelete: 'cascade' }),

    // Combined searchable text (name + category + notes + location)
    searchText: text('search_text').notNull(),

    // Individual fields for prefix matching
    nameTokens: text('name_tokens').notNull(), // Normalized lowercase tokens
    categoryTokens: varchar('category_tokens', { length: 255 }),
    notesTokens: text('notes_tokens'),
    locationName: varchar('location_name', { length: 255 }),

    // Prefix index for autocomplete (first 3 chars of each word)
    prefixTokens: text('prefix_tokens').notNull(),

    // Metadata
    lastIndexedAt: timestamp('last_indexed_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    // User ID index for filtering
    userIdIdx: index('search_index_user_id_idx').on(table.userId),

    // Item ID index for fast lookups
    itemIdIdx: index('search_index_item_id_idx').on(table.itemId),

    // Full-text search indexes using GIN
    // These will be created via raw SQL for tsvector support
    searchTextIdx: index('search_index_search_text_idx').on(table.searchText),

    // Prefix index for autocomplete
    prefixTokensIdx: index('search_index_prefix_tokens_idx').on(
      table.prefixTokens
    ),

    // Last indexed for rebuild tracking
    lastIndexedAtIdx: index('search_index_last_indexed_at_idx').on(
      table.lastIndexedAt
    ),
  })
);

/**
 * TypeScript types inferred from Drizzle schema
 */
export type SearchIndexEntry = typeof searchIndex.$inferSelect;
export type NewSearchIndexEntry = typeof searchIndex.$inferInsert;

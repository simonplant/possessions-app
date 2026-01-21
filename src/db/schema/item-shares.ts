import { pgTable, uuid, text, timestamp, varchar, boolean, integer, index } from 'drizzle-orm/pg-core';
import { items } from './items';
import { users } from './users';
import { relations } from 'drizzle-orm';

/**
 * Item Shares Table
 *
 * Stores time-limited shareable links for items.
 * Used for sharing item details with buyers, insurers, or other parties.
 *
 * Backlog Item D5-001: Single item share - Proof for buyer/insurer
 */
export const itemShares = pgTable(
  'item_shares',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),

    // Short code for URL-friendly share links
    shareCode: varchar('share_code', { length: 32 }).notNull().unique(),

    // Share configuration
    purpose: varchar('purpose', { length: 100 }), // 'buyer', 'insurer', 'appraisal', 'other'
    recipientEmail: varchar('recipient_email', { length: 255 }), // Optional recipient tracking

    // Expiration and access control
    expiresAt: timestamp('expires_at').notNull(),
    maxViews: integer('max_views'), // null = unlimited
    viewCount: integer('view_count').default(0).notNull(),

    // Status
    isActive: boolean('is_active').default(true).notNull(),
    revokedAt: timestamp('revoked_at'),

    // What's included in the share
    includePhotos: boolean('include_photos').default(true).notNull(),
    includeValue: boolean('include_value').default(true).notNull(),
    includeLocation: boolean('include_location').default(false).notNull(),
    includeHistory: boolean('include_history').default(false).notNull(),
    includeDocuments: boolean('include_documents').default(false).notNull(),

    // Last access tracking
    lastViewedAt: timestamp('last_viewed_at'),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdIdx: index('item_shares_user_id_idx').on(table.userId),
    itemIdIdx: index('item_shares_item_id_idx').on(table.itemId),
    shareCodeIdx: index('item_shares_share_code_idx').on(table.shareCode),
    expiresAtIdx: index('item_shares_expires_at_idx').on(table.expiresAt),
  })
);

/**
 * Share purpose enum for type safety
 */
export const SharePurpose = {
  BUYER: 'buyer',
  INSURER: 'insurer',
  APPRAISAL: 'appraisal',
  OTHER: 'other',
} as const;

export type SharePurpose = (typeof SharePurpose)[keyof typeof SharePurpose];

/**
 * Share options for creating a new share
 */
export interface CreateShareOptions {
  itemId: string;
  userId: string;
  purpose?: SharePurpose;
  recipientEmail?: string;
  expiresInHours?: number; // Default 72 hours (3 days)
  maxViews?: number;
  includePhotos?: boolean;
  includeValue?: boolean;
  includeLocation?: boolean;
  includeHistory?: boolean;
  includeDocuments?: boolean;
}

/**
 * Item Shares relations
 */
export const itemSharesRelations = relations(itemShares, ({ one }) => ({
  user: one(users, {
    fields: [itemShares.userId],
    references: [users.id],
  }),
  item: one(items, {
    fields: [itemShares.itemId],
    references: [items.id],
  }),
}));

export type ItemShare = typeof itemShares.$inferSelect;
export type NewItemShare = typeof itemShares.$inferInsert;

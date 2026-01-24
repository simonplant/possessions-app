import {
  pgTable,
  uuid,
  text,
  timestamp,
  varchar,
  boolean,
  integer,
  index,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { items } from './items';
import { locations } from './locations';
import { users } from './users';
import { relations } from 'drizzle-orm';

/**
 * Share scope enum
 * - item: Share a single item
 * - location: Share all items in a location
 * - all: Share entire inventory
 */
export const shareScopeEnum = pgEnum('share_scope', ['item', 'location', 'all']);

/**
 * Inventory Shares Table
 *
 * Stores read-only shareable links for inventory viewing.
 * Recipients can view but not modify the shared inventory.
 *
 * Backlog Item I2-001: Read-only sharing - Share inventory with trusted person
 */
export const inventoryShares = pgTable(
  'inventory_shares',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Short code for URL-friendly share links
    shareCode: varchar('share_code', { length: 32 }).notNull().unique(),

    // Share scope
    scope: shareScopeEnum('scope').notNull(),

    // Optional reference to specific item or location based on scope
    itemId: uuid('item_id').references(() => items.id, { onDelete: 'cascade' }),
    locationId: uuid('location_id').references(() => locations.id, { onDelete: 'cascade' }),

    // Share metadata
    name: varchar('name', { length: 255 }), // Optional friendly name for the share
    recipientName: varchar('recipient_name', { length: 255 }), // Who the share is for
    recipientEmail: varchar('recipient_email', { length: 255 }), // Optional recipient tracking

    // Expiration and access control
    expiresAt: timestamp('expires_at'), // null = no expiration
    maxViews: integer('max_views'), // null = unlimited
    viewCount: integer('view_count').default(0).notNull(),

    // Status
    isActive: boolean('is_active').default(true).notNull(),
    revokedAt: timestamp('revoked_at'),

    // What's included in the share (view-only, so these control visibility)
    includePhotos: boolean('include_photos').default(true).notNull(),
    includeValues: boolean('include_values').default(false).notNull(),
    includeLocations: boolean('include_locations').default(true).notNull(),
    includeNotes: boolean('include_notes').default(false).notNull(),

    // Access tracking
    lastViewedAt: timestamp('last_viewed_at'),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdIdx: index('inventory_shares_user_id_idx').on(table.userId),
    shareCodeIdx: index('inventory_shares_share_code_idx').on(table.shareCode),
    itemIdIdx: index('inventory_shares_item_id_idx').on(table.itemId),
    locationIdIdx: index('inventory_shares_location_id_idx').on(table.locationId),
    expiresAtIdx: index('inventory_shares_expires_at_idx').on(table.expiresAt),
    isActiveIdx: index('inventory_shares_is_active_idx').on(table.isActive),
  })
);

/**
 * Share Access Log Table
 *
 * Tracks each access to a shared link for analytics.
 */
export const inventoryShareAccess = pgTable(
  'inventory_share_access',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    shareId: uuid('share_id')
      .notNull()
      .references(() => inventoryShares.id, { onDelete: 'cascade' }),

    // Access details
    accessedAt: timestamp('accessed_at').defaultNow().notNull(),
    ipAddress: varchar('ip_address', { length: 45 }), // IPv6 max length
    userAgent: text('user_agent'),
  },
  (table) => ({
    shareIdIdx: index('inventory_share_access_share_id_idx').on(table.shareId),
    accessedAtIdx: index('inventory_share_access_accessed_at_idx').on(table.accessedAt),
  })
);

/**
 * Share scope type
 */
export const ShareScope = {
  ITEM: 'item',
  LOCATION: 'location',
  ALL: 'all',
} as const;

export type ShareScope = (typeof ShareScope)[keyof typeof ShareScope];

/**
 * Create share options
 */
export interface CreateInventoryShareOptions {
  userId: string;
  scope: ShareScope;
  itemId?: string;
  locationId?: string;
  name?: string;
  recipientName?: string;
  recipientEmail?: string;
  expiresInHours?: number; // null for no expiration
  maxViews?: number;
  includePhotos?: boolean;
  includeValues?: boolean;
  includeLocations?: boolean;
  includeNotes?: boolean;
}

/**
 * Inventory Shares relations
 */
export const inventorySharesRelations = relations(inventoryShares, ({ one, many }) => ({
  user: one(users, {
    fields: [inventoryShares.userId],
    references: [users.id],
  }),
  item: one(items, {
    fields: [inventoryShares.itemId],
    references: [items.id],
  }),
  location: one(locations, {
    fields: [inventoryShares.locationId],
    references: [locations.id],
  }),
  accessLog: many(inventoryShareAccess),
}));

export const inventoryShareAccessRelations = relations(inventoryShareAccess, ({ one }) => ({
  share: one(inventoryShares, {
    fields: [inventoryShareAccess.shareId],
    references: [inventoryShares.id],
  }),
}));

export type InventoryShare = typeof inventoryShares.$inferSelect;
export type NewInventoryShare = typeof inventoryShares.$inferInsert;
export type InventoryShareAccess = typeof inventoryShareAccess.$inferSelect;
export type NewInventoryShareAccess = typeof inventoryShareAccess.$inferInsert;

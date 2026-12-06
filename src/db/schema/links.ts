import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * View links (R16), capture links and captures (R17). Link tokens are stored only as SHA-256 hex (R23).
 * Captures are inventory rows: written through the domain Writer, so they carry the shared columns.
 */

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const VIEW_KINDS = ['place', 'item', 'search', 'activity'] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];
export const CAPTURE_TARGETS = ['item', 'place'] as const;
export type CaptureTargetKind = (typeof CAPTURE_TARGETS)[number];

export const viewLinks = pgTable(
  'view_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    view: varchar('view', { length: 20 }).$type<ViewKind>().notNull(),
    targetId: uuid('target_id'),
    query: text('query'),
    principalId: text('principal_id').notNull(),
    clientName: text('client_name').notNull(),
    expiresAt: ts('expires_at').notNull(),
    revokedAt: ts('revoked_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('view_links_user_id_idx').on(t.userId),
    index('view_links_expires_at_idx').on(t.expiresAt),
    check('view_links_view_check', sql`${t.view} in ('place', 'item', 'search', 'activity')`),
  ]
);

export const captureLinks = pgTable(
  'capture_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetKind: varchar('target_kind', { length: 10 }).$type<CaptureTargetKind>().notNull(),
    targetId: uuid('target_id').notNull(),
    principalId: text('principal_id').notNull(),
    clientName: text('client_name').notNull(),
    expiresAt: ts('expires_at').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('capture_links_user_id_idx').on(t.userId),
    index('capture_links_expires_at_idx').on(t.expiresAt),
    check('capture_links_target_kind_check', sql`${t.targetKind} in ('item', 'place')`),
  ]
);

/** Photos uploaded to a place's capture link, waiting to become items (add_items `captureIds`). */
export const captures = pgTable(
  'captures',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** A location, area or container. */
    placeId: uuid('place_id').notNull(),
    linkId: uuid('link_id').references(() => captureLinks.id, { onDelete: 'set null' }),
    storageKey: text('storage_key').notNull(),
    thumbnailKey: text('thumbnail_key'),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    size: integer('size').notNull(),
    sha256: varchar('sha256', { length: 64 }).notNull(),
    filename: varchar('filename', { length: 255 }),
    processedAt: timestamp('processed_at'),
    /** The item this capture became. */
    itemId: uuid('item_id'),
    deletedAt: timestamp('deleted_at'),
    lastChangeId: uuid('last_change_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('captures_user_place_idx').on(t.userId, t.placeId, t.createdAt, t.id),
    index('captures_link_id_idx').on(t.linkId),
  ]
);

export type ViewLinkRow = typeof viewLinks.$inferSelect;
export type CaptureLinkRow = typeof captureLinks.$inferSelect;
export type CaptureRow = typeof captures.$inferSelect;

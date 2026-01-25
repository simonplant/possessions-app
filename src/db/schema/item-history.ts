import { pgTable, text, timestamp, uuid, varchar, jsonb, index } from 'drizzle-orm/pg-core';
import { items } from './items';
import { locations } from './locations';
import { areas } from './areas';
import { containers } from './containers';

/**
 * ItemHistory Table
 *
 * Immutable event log for all item changes.
 * PRD Requirement: "Truth Over Time" - system must answer "Where was this last known to be?" with evidence
 *
 * CRITICAL: This table is APPEND-ONLY. Events are never updated or deleted.
 * Every state change, location change, or significant item operation creates an event.
 *
 * PRD mandated fields:
 * - item_id
 * - previous_state / new_state
 * - from_location / to_location (now from_area / to_area)
 * - actor (who made the change)
 * - timestamp
 */
export const itemHistory = pgTable(
  'item_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // Item reference
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),

    // Event type
    eventType: varchar('event_type', { length: 50 }).notNull(),
    // 'created', 'moved', 'state_changed', 'packed', 'unpacked',
    // 'loaned', 'returned', 'updated', 'deleted'

    // State transitions (nullable - only for state change events)
    previousState: varchar('previous_state', { length: 50 }),
    newState: varchar('new_state', { length: 50 }),

    // Location transitions (nullable - only for move events)
    fromLocationId: uuid('from_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),
    fromAreaId: uuid('from_area_id').references(() => areas.id, {
      onDelete: 'set null',
    }),
    fromContainerId: uuid('from_container_id').references(() => containers.id, {
      onDelete: 'set null',
    }),

    toLocationId: uuid('to_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),
    toAreaId: uuid('to_area_id').references(() => areas.id, {
      onDelete: 'set null',
    }),
    toContainerId: uuid('to_container_id').references(() => containers.id, {
      onDelete: 'set null',
    }),

    // Actor tracking
    actorId: text('actor_id'), // User ID who triggered the event
    actorType: varchar('actor_type', { length: 50 }).default('user').notNull(), // 'user', 'system', 'api'

    // Evidence and context
    evidencePhotoUrl: text('evidence_photo_url'), // Photo proof of the event (moving, packing, etc.)
    metadata: jsonb('metadata'), // Flexible event-specific data

    // Notes
    notes: text('notes'), // User-provided context

    // Timestamp (immutable - set on creation)
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    // Performance indexes for history queries
    itemIdIdx: index('item_history_item_id_idx').on(table.itemId),
    createdAtIdx: index('item_history_created_at_idx').on(table.createdAt),
    // Composite index for timeline queries (item + time order)
    itemTimelineIdx: index('item_history_item_timeline_idx').on(table.itemId, table.createdAt),
  })
);

/**
 * Event type enum for type safety
 */
export const ItemEventType = {
  CREATED: 'created',
  MOVED: 'moved',
  STATE_CHANGED: 'state_changed',
  PACKED: 'packed',
  UNPACKED: 'unpacked',
  LOANED: 'loaned',
  RETURNED: 'returned',
  UPDATED: 'updated',
  DELETED: 'deleted',
  VERIFIED: 'verified', // Location verification during audit
  FOUND: 'found', // Item was lost/unknown, now found
  LOST: 'lost', // Item marked as lost
  // Lifecycle events
  LISTED: 'listed', // Item listed for sale
  SOLD: 'sold', // Item sold (terminal)
  UNLISTED: 'unlisted', // Item removed from sale
  DONATED: 'donated', // Item donated (terminal)
  DISPOSED: 'disposed', // Item disposed/discarded (terminal)
  // Condition tracking events (C4-001)
  CONDITION_UPDATED: 'condition_updated', // Item condition changed
  // Sharing events (D5-001)
  SHARED: 'shared', // Item shared with external party
  // Trade-in events (SELL-INT-007)
  TRADED_IN: 'traded_in', // Item traded in for value (terminal)
} as const;

export type ItemEventType = (typeof ItemEventType)[keyof typeof ItemEventType];

/**
 * TypeScript types inferred from Drizzle schema
 */
export type ItemHistory = typeof itemHistory.$inferSelect;
export type NewItemHistory = typeof itemHistory.$inferInsert;

/**
 * Helper type for creating history events with required context
 */
export type CreateHistoryEvent = {
  itemId: string;
  eventType: ItemEventType;
  actorId?: string;
  actorType?: 'user' | 'system' | 'api';

  // State transition
  previousState?: string;
  newState?: string;

  // Location transition
  fromLocationId?: string;
  fromAreaId?: string;
  fromContainerId?: string;
  toLocationId?: string;
  toAreaId?: string;
  toContainerId?: string;

  // Evidence and context
  evidencePhotoUrl?: string;
  metadata?: Record<string, unknown>;
  notes?: string;
};

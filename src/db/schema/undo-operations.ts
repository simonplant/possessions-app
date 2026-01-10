import {
  pgTable,
  uuid,
  varchar,
  text,
  jsonb,
  timestamp,
  boolean,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * UndoOperations Table
 *
 * Stores reversible operations with their pre-change state for undo functionality.
 * Operations expire after 24 hours and are pruned daily.
 *
 * Supported operations:
 * - move: Item moved to new location
 * - unpack: Container unpacked (all items moved)
 * - delete: Item/container deleted (soft delete with state capture)
 * - merge: Items merged together
 * - bulk_update: Bulk update to multiple items
 * - bulk_move: Multiple items moved at once
 * - bulk_delete: Multiple items deleted at once
 */

export const UndoOperationType = {
  MOVE: 'move',
  UNPACK: 'unpack',
  DELETE: 'delete',
  MERGE: 'merge',
  BULK_UPDATE: 'bulk_update',
  BULK_MOVE: 'bulk_move',
  BULK_DELETE: 'bulk_delete',
} as const;

export type UndoOperationType = (typeof UndoOperationType)[keyof typeof UndoOperationType];

/**
 * Pre-change state for a single entity (item, container, etc.)
 */
export interface EntityState {
  entityType: 'item' | 'container' | 'location' | 'property';
  entityId: string;
  data: Record<string, unknown>;
}

/**
 * Undo operation metadata
 */
export interface UndoOperationMetadata {
  description?: string;
  affectedEntityCount?: number;
  cascadeOperationIds?: string[];
  originalOperationId?: string;
}

export const undoOperations = pgTable(
  'undo_operations',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // User who performed the operation
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Actor who performed the operation (may differ from user in system actions)
    actorId: text('actor_id'),

    // Type of operation
    operationType: varchar('operation_type', { length: 50 }).$type<UndoOperationType>().notNull(),

    // Primary entity affected (e.g., the item that was moved)
    primaryEntityType: varchar('primary_entity_type', { length: 50 }).notNull(),
    primaryEntityId: uuid('primary_entity_id').notNull(),

    // Pre-change state - serialized snapshot of entity before operation
    previousState: jsonb('previous_state').$type<EntityState[]>().notNull(),

    // Cascade state - for operations affecting multiple entities (e.g., unpack all items in container)
    cascadeState: jsonb('cascade_state').$type<EntityState[]>(),

    // Operation metadata
    metadata: jsonb('metadata').$type<UndoOperationMetadata>(),

    // Human-readable description of the operation
    description: text('description'),

    // Whether this undo operation has been executed
    undone: boolean('undone').default(false).notNull(),

    // When the undo was executed
    undoneAt: timestamp('undone_at'),

    // Expiration - 24 hours from creation
    expiresAt: timestamp('expires_at').notNull(),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    // Find operations by user
    userIdIdx: index('undo_operations_user_id_idx').on(table.userId),
    // Find operations by entity
    entityIdx: index('undo_operations_entity_idx').on(
      table.primaryEntityType,
      table.primaryEntityId
    ),
    // Find pending (not undone, not expired) operations
    pendingIdx: index('undo_operations_pending_idx').on(table.undone, table.expiresAt),
    // Find expired operations for pruning
    expiresAtIdx: index('undo_operations_expires_at_idx').on(table.expiresAt),
    // Recent operations by user
    userCreatedIdx: index('undo_operations_user_created_idx').on(table.userId, table.createdAt),
  })
);

// TypeScript types
export type UndoOperation = typeof undoOperations.$inferSelect;
export type NewUndoOperation = typeof undoOperations.$inferInsert;

/**
 * Helper type for creating undo operations
 */
export interface CreateUndoOperation {
  userId: string;
  actorId?: string;
  operationType: UndoOperationType;
  primaryEntityType: string;
  primaryEntityId: string;
  previousState: EntityState[];
  cascadeState?: EntityState[];
  metadata?: UndoOperationMetadata;
  description?: string;
}

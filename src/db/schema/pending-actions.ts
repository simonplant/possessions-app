import {
  pgTable,
  uuid,
  text,
  varchar,
  jsonb,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * Pending Actions Schema (INT-003)
 * Stores agent-requested modifications that require user confirmation
 *
 * Used by MCP server tools:
 * - requestAdd: Create a new item (pending user approval)
 * - requestMove: Move an item to a new location (pending user approval)
 */

// Action types
export const PendingActionType = {
  ADD_ITEM: 'ADD_ITEM', // Agent wants to add a new item
  MOVE_ITEM: 'MOVE_ITEM', // Agent wants to move an item
} as const;

export type PendingActionType = (typeof PendingActionType)[keyof typeof PendingActionType];

// Action status
export const PendingActionStatus = {
  PENDING: 'PENDING', // Waiting for user action
  CONFIRMED: 'CONFIRMED', // User confirmed, action executed
  REJECTED: 'REJECTED', // User rejected, no action taken
  EXPIRED: 'EXPIRED', // Expired after 24 hours
} as const;

export type PendingActionStatus =
  (typeof PendingActionStatus)[keyof typeof PendingActionStatus];

// Data structures for different action types
export interface AddItemActionData {
  name: string;
  category?: string;
  description?: string;
  buildingId?: string;
  locationId?: string;
  containerId?: string;
  notes?: string;
  images?: string[];
}

export interface MoveItemActionData {
  itemId: string;
  itemName: string;
  fromBuildingId?: string;
  fromLocationId?: string;
  fromContainerId?: string;
  toBuildingId: string;
  toLocationId?: string;
  toContainerId?: string;
  reason?: string;
}

export type PendingActionData = AddItemActionData | MoveItemActionData;

export const pendingActions = pgTable(
  'pending_actions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Action details
    actionType: varchar('action_type', { length: 50 })
      .$type<PendingActionType>()
      .notNull(),
    status: varchar('status', { length: 50 })
      .$type<PendingActionStatus>()
      .notNull()
      .default('PENDING'),

    // Action data (specific to action type)
    data: jsonb('data').$type<PendingActionData>().notNull(),

    // Agent context
    agentMessage: text('agent_message'), // Message from agent explaining the action
    agentSessionId: text('agent_session_id'), // For correlating actions within a session

    // User feedback
    userFeedback: text('user_feedback'), // Why user rejected, or notes on confirmation

    // Resulting resource ID (if confirmed and executed)
    resultResourceId: uuid('result_resource_id'), // ID of created/modified resource

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(), // 24 hours from creation
    confirmedAt: timestamp('confirmed_at'),
    rejectedAt: timestamp('rejected_at'),
    executedAt: timestamp('executed_at'),
  },
  (table) => ({
    userIdIdx: index('pending_actions_user_id_idx').on(table.userId),
    statusIdx: index('pending_actions_status_idx').on(table.status),
    expiresAtIdx: index('pending_actions_expires_at_idx').on(table.expiresAt),
    userStatusIdx: index('pending_actions_user_status_idx').on(table.userId, table.status),
  })
);

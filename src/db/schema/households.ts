import { pgTable, text, timestamp, uuid, varchar, pgEnum, index, unique } from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * Household Permission Levels
 * DATA-004: Multi-user households - Shared inventory
 */
export const householdRoleEnum = pgEnum('household_role', ['admin', 'editor', 'viewer']);

/**
 * Household Invitation Status
 */
export const invitationStatusEnum = pgEnum('invitation_status', [
  'pending',
  'accepted',
  'declined',
  'expired',
]);

/**
 * Households Table
 *
 * Groups users sharing inventory access.
 * Each household has one or more admins who can invite other members.
 */
export const households = pgTable('households', {
  id: uuid('id').defaultRandom().primaryKey(),

  // Basic info
  name: varchar('name', { length: 255 }).notNull(),

  // Owner/creator (always an admin)
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Household Members Table
 *
 * Junction table linking users to households with role-based permissions.
 */
export const householdMembers = pgTable(
  'household_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),

    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    role: householdRoleEnum('role').notNull().default('viewer'),

    // Who invited this member
    invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),

    // When the member joined
    joinedAt: timestamp('joined_at').defaultNow().notNull(),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    // Prevent duplicate memberships
    uniqueMembership: unique('unique_household_member').on(table.householdId, table.userId),
    // Indexes for common queries
    householdIdx: index('household_members_household_idx').on(table.householdId),
    userIdx: index('household_members_user_idx').on(table.userId),
  })
);

/**
 * Household Invitations Table
 *
 * Tracks pending invitations to join households.
 */
export const householdInvitations = pgTable(
  'household_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),

    // Email of invitee (may not be a user yet)
    email: varchar('email', { length: 255 }).notNull(),

    // Role the invitee will have when they accept
    role: householdRoleEnum('role').notNull().default('viewer'),

    // Who sent the invitation
    invitedBy: text('invited_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    status: invitationStatusEnum('status').notNull().default('pending'),

    // Token for secure invitation link
    token: varchar('token', { length: 64 }).notNull().unique(),

    // Expiration (default 7 days from creation)
    expiresAt: timestamp('expires_at').notNull(),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    // Indexes
    householdIdx: index('household_invitations_household_idx').on(table.householdId),
    emailIdx: index('household_invitations_email_idx').on(table.email),
    tokenIdx: index('household_invitations_token_idx').on(table.token),
  })
);

/**
 * Household Activity Table
 *
 * Tracks member activity within a household for "who changed what" visibility.
 */
export const householdActivity = pgTable(
  'household_activity',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),

    actorId: text('actor_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Action type (created, updated, moved, packed, etc.)
    action: varchar('action', { length: 50 }).notNull(),

    // Resource type (item, container, location, building)
    resourceType: varchar('resource_type', { length: 50 }).notNull(),

    // Resource ID
    resourceId: uuid('resource_id').notNull(),

    // Human-readable description
    description: text('description').notNull(),

    // Additional metadata
    metadata: text('metadata'), // JSON stringified

    // Timestamp
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    householdIdx: index('household_activity_household_idx').on(table.householdId),
    actorIdx: index('household_activity_actor_idx').on(table.actorId),
    createdAtIdx: index('household_activity_created_at_idx').on(table.createdAt),
    // Composite index for household timeline queries
    householdTimelineIdx: index('household_activity_timeline_idx').on(
      table.householdId,
      table.createdAt
    ),
  })
);

/**
 * Permission level constants
 */
export const HouseholdRole = {
  ADMIN: 'admin',
  EDITOR: 'editor',
  VIEWER: 'viewer',
} as const;

export type HouseholdRole = (typeof HouseholdRole)[keyof typeof HouseholdRole];

/**
 * Invitation status constants
 */
export const InvitationStatus = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  DECLINED: 'declined',
  EXPIRED: 'expired',
} as const;

export type InvitationStatus = (typeof InvitationStatus)[keyof typeof InvitationStatus];

/**
 * TypeScript types inferred from Drizzle schema
 */
export type Household = typeof households.$inferSelect;
export type NewHousehold = typeof households.$inferInsert;

export type HouseholdMember = typeof householdMembers.$inferSelect;
export type NewHouseholdMember = typeof householdMembers.$inferInsert;

export type HouseholdInvitation = typeof householdInvitations.$inferSelect;
export type NewHouseholdInvitation = typeof householdInvitations.$inferInsert;

export type HouseholdActivityRecord = typeof householdActivity.$inferSelect;
export type NewHouseholdActivity = typeof householdActivity.$inferInsert;

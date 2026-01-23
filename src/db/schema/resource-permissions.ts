import {
  pgTable,
  uuid,
  text,
  timestamp,
  pgEnum,
  index,
  unique,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { households } from './households';

/**
 * Resource Permission Levels
 * L3-001: Permission management - Control sharing
 *
 * Defines what actions a user can perform on shared resources
 */
export const permissionLevelEnum = pgEnum('permission_level', ['view', 'edit', 'admin']);

/**
 * Resource Types for Scoped Sharing
 * Allows sharing at different granularity levels
 */
export const sharedResourceTypeEnum = pgEnum('shared_resource_type', [
  'location', // Share an entire location (and all items within)
  'container', // Share a specific container (and items within)
  'all', // Share all resources in household
]);

/**
 * Resource Permissions Table
 *
 * L3-001: Scoped sharing - Control who can access what within a household
 *
 * This table enables fine-grained permission control:
 * - Share by location (all items in a location)
 * - Share by container (all items in a container)
 * - Share everything (all household resources)
 *
 * Permissions cascade: location share includes all areas/containers/items within
 */
export const resourcePermissions = pgTable(
  'resource_permissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // The household this permission belongs to
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),

    // The user receiving the permission (must be a household member)
    grantedToUserId: text('granted_to_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Who granted this permission
    grantedByUserId: text('granted_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Permission level
    permissionLevel: permissionLevelEnum('permission_level').notNull().default('view'),

    // Resource type and scope
    resourceType: sharedResourceTypeEnum('resource_type').notNull(),

    // Resource ID (null for 'all' type)
    // For 'location' type: references locations.id
    // For 'container' type: references containers.id
    resourceId: uuid('resource_id'),

    // Optional notes about why this permission was granted
    notes: text('notes'),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    // Prevent duplicate permissions
    uniquePermission: unique('unique_resource_permission').on(
      table.householdId,
      table.grantedToUserId,
      table.resourceType,
      table.resourceId
    ),
    // Indexes for common queries
    householdIdx: index('resource_permissions_household_idx').on(table.householdId),
    grantedToIdx: index('resource_permissions_granted_to_idx').on(table.grantedToUserId),
    resourceIdx: index('resource_permissions_resource_idx').on(table.resourceType, table.resourceId),
    // Composite for checking user permissions
    userPermissionIdx: index('resource_permissions_user_permission_idx').on(
      table.householdId,
      table.grantedToUserId,
      table.resourceType
    ),
  })
);

/**
 * Permission Level Constants
 */
export const PermissionLevel = {
  VIEW: 'view', // Can view resources but not modify
  EDIT: 'edit', // Can view and modify resources
  ADMIN: 'admin', // Full access including delete and permission management
} as const;

export type PermissionLevel = (typeof PermissionLevel)[keyof typeof PermissionLevel];

/**
 * Shared Resource Type Constants
 */
export const SharedResourceType = {
  LOCATION: 'location',
  CONTAINER: 'container',
  ALL: 'all',
} as const;

export type SharedResourceType = (typeof SharedResourceType)[keyof typeof SharedResourceType];

/**
 * TypeScript types inferred from Drizzle schema
 */
export type ResourcePermission = typeof resourcePermissions.$inferSelect;
export type NewResourcePermission = typeof resourcePermissions.$inferInsert;

/**
 * Permission with related data for API responses
 */
export interface ResourcePermissionWithDetails extends ResourcePermission {
  grantedTo?: {
    id: string;
    name: string | null;
    email: string;
  };
  grantedBy?: {
    id: string;
    name: string | null;
    email: string;
  };
  resource?: {
    id: string;
    name: string;
    type?: string;
  };
}

import {
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
  boolean,
  integer,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { items } from './items';

/**
 * Project Types
 *
 * C3-001: Collections/Projects for grouping items in workflows
 */
export const ProjectType = {
  MOVE: 'move', // Moving project
  DECLUTTER: 'declutter', // Decluttering/organizing project
  AUDIT: 'audit', // Inventory audit project
} as const;

export type ProjectType = (typeof ProjectType)[keyof typeof ProjectType];

/**
 * Project Status
 */
export const ProjectStatus = {
  ACTIVE: 'active', // Project is in progress
  PAUSED: 'paused', // Project is temporarily paused
  COMPLETED: 'completed', // Project is finished
  CANCELLED: 'cancelled', // Project was cancelled
} as const;

export type ProjectStatus = (typeof ProjectStatus)[keyof typeof ProjectStatus];

/**
 * Projects Table
 *
 * Generic project entity for grouping items in workflows (move, declutter, audit)
 */
export const projects = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Basic info
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    type: varchar('type', { length: 50 }).$type<ProjectType>().notNull(),

    // Status tracking
    status: varchar('status', { length: 50 })
      .$type<ProjectStatus>()
      .notNull()
      .default('active'),

    // Progress tracking
    totalItems: integer('total_items').default(0).notNull(),
    processedItems: integer('processed_items').default(0).notNull(),

    // Archival
    isArchived: boolean('is_archived').default(false).notNull(),
    archivedAt: timestamp('archived_at'),

    // Metadata
    metadata: text('metadata').$type<string>(), // JSON string for type-specific data

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => ({
    userIdIdx: index('projects_user_id_idx').on(table.userId),
    typeIdx: index('projects_type_idx').on(table.type),
    statusIdx: index('projects_status_idx').on(table.status),
    userTypeIdx: index('projects_user_type_idx').on(table.userId, table.type),
  })
);

/**
 * Project Items Junction Table
 *
 * Links items to projects (many-to-many)
 */
export const projectItems = pgTable(
  'project_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),

    // Processing status for this item in the project
    isProcessed: boolean('is_processed').default(false).notNull(),
    processedAt: timestamp('processed_at'),

    // Notes specific to this item in this project
    notes: text('notes'),

    // Timestamps
    addedAt: timestamp('added_at').defaultNow().notNull(),
  },
  (table) => ({
    projectIdIdx: index('project_items_project_id_idx').on(table.projectId),
    itemIdIdx: index('project_items_item_id_idx').on(table.itemId),
    // Unique constraint: item can only be in a project once
    projectItemUnique: index('project_items_unique_idx').on(table.projectId, table.itemId),
  })
);

/**
 * TypeScript types
 */
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type ProjectItem = typeof projectItems.$inferSelect;
export type NewProjectItem = typeof projectItems.$inferInsert;

import { pgTable, text, timestamp, uuid, varchar, date, boolean } from 'drizzle-orm/pg-core';
import { properties } from './properties';

/**
 * Moving Projects Table
 *
 * PHASE 2: Moving workflow management
 * Tracks moves between properties with checklists and timeline
 */
export const movingProjects = pgTable('moving_projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),

  // Basic info
  name: varchar('name', { length: 255 }).notNull(), // "Move to Seattle"
  description: text('description'),

  // Move details
  fromPropertyId: uuid('from_property_id').references(() => properties.id, {
    onDelete: 'set null',
  }),
  toPropertyId: uuid('to_property_id').references(() => properties.id, {
    onDelete: 'set null',
  }),

  // Timeline
  startDate: date('start_date'),
  moveDate: date('move_date'), // Target moving day
  completionDate: date('completion_date'), // Actual completion

  // Status tracking
  status: varchar('status', { length: 50 }).notNull().default('planning'),
  // 'planning', 'packing', 'in_transit', 'unpacking', 'completed', 'cancelled'

  // Metadata
  isArchived: boolean('is_archived').default(false).notNull(),
  notes: text('notes'),

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Moving Project Status enum
 */
export const MovingProjectStatus = {
  PLANNING: 'planning',
  PACKING: 'packing',
  IN_TRANSIT: 'in_transit',
  UNPACKING: 'unpacking',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const;

export type MovingProjectStatus = (typeof MovingProjectStatus)[keyof typeof MovingProjectStatus];

/**
 * Moving Tasks Table
 *
 * Checklist items for moving projects
 */
export const movingTasks = pgTable('moving_tasks', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => movingProjects.id, { onDelete: 'cascade' }),

  // Task details
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description'),
  category: varchar('category', { length: 50 }), // 'packing', 'logistics', 'utilities', 'cleaning'

  // Status
  isCompleted: boolean('is_completed').default(false).notNull(),
  completedAt: timestamp('completed_at'),
  completedBy: text('completed_by'),

  // Scheduling
  dueDate: date('due_date'),
  priority: varchar('priority', { length: 20 }).default('medium'), // 'low', 'medium', 'high'

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * TypeScript types
 */
export type MovingProject = typeof movingProjects.$inferSelect;
export type NewMovingProject = typeof movingProjects.$inferInsert;
export type MovingTask = typeof movingTasks.$inferSelect;
export type NewMovingTask = typeof movingTasks.$inferInsert;

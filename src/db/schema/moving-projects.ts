import { pgTable, text, timestamp, uuid, varchar, date, boolean } from 'drizzle-orm/pg-core';
import { buildings } from './buildings';

/**
 * Moving Projects Table
 *
 * PHASE 2: Moving workflow management
 * Tracks moves between buildings with checklists and timeline
 */
export const movingProjects = pgTable('moving_projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),

  // Basic info
  name: varchar('name', { length: 255 }).notNull(), // "Move to Seattle"
  description: text('description'),

  // Move details
  fromBuildingId: uuid('from_building_id').references(() => buildings.id, {
    onDelete: 'set null',
  }),
  toBuildingId: uuid('to_building_id').references(() => buildings.id, {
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

  // Prompt dismissal tracking (for move date reminders)
  promptDismissedAt: timestamp('prompt_dismissed_at'), // When user permanently dismissed prompts
  promptSnoozedUntil: timestamp('prompt_snoozed_until'), // When snooze expires (1 day after snooze)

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

import { Database } from '@/db/client';
import { movingProjects, movingTasks, MovingProjectStatus, items } from '@/db/schema';
import { eq, and, desc, count } from 'drizzle-orm';

/**
 * Supply item for moving
 */
export type SupplyItem = {
  name: string;
  quantity: number;
  category: 'boxes' | 'packing' | 'tools' | 'miscellaneous';
  notes?: string;
};

/**
 * Generated supply list based on inventory size
 */
export type SupplyList = {
  totalItems: number;
  supplies: SupplyItem[];
  estimatedBoxes: {
    small: number;
    medium: number;
    large: number;
  };
};

/**
 * MovingService
 *
 * PHASE 2: Moving workflow management
 * Handles moving projects, tasks, and container relocation tracking
 */
export class MovingService {
  constructor(private db: Database) {}

  // ========================================
  // Moving Projects
  // ========================================

  async createProject(data: typeof movingProjects.$inferInsert) {
    const [project] = await this.db.insert(movingProjects).values(data).returning();
    return project;
  }

  async getProject(id: string) {
    return await this.db.query.movingProjects.findFirst({
      where: eq(movingProjects.id, id),
      with: {
        fromLocation: true,
        toLocation: true,
        tasks: {
          orderBy: (tasks, { asc }) => [asc(tasks.dueDate), asc(tasks.createdAt)],
        },
      },
    });
  }

  async getUserProjects(userId: string, includeArchived = false) {
    const where = includeArchived
      ? eq(movingProjects.userId, userId)
      : and(eq(movingProjects.userId, userId), eq(movingProjects.isArchived, false));

    return await this.db.query.movingProjects.findMany({
      where,
      with: {
        fromLocation: true,
        toLocation: true,
        tasks: true,
      },
      orderBy: [desc(movingProjects.createdAt)],
    });
  }

  async getActiveProjects(userId: string) {
    return await this.db.query.movingProjects.findMany({
      where: and(eq(movingProjects.userId, userId), eq(movingProjects.isArchived, false)),
      with: {
        fromLocation: true,
        toLocation: true,
        tasks: true,
      },
      orderBy: [desc(movingProjects.moveDate)],
    });
  }

  async updateProject(id: string, data: Partial<typeof movingProjects.$inferInsert>) {
    const [updated] = await this.db
      .update(movingProjects)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(movingProjects.id, id))
      .returning();
    return updated;
  }

  async updateProjectStatus(id: string, status: MovingProjectStatus) {
    return await this.updateProject(id, { status });
  }

  async archiveProject(id: string) {
    return await this.updateProject(id, {
      isArchived: true,
      status: 'completed',
    });
  }

  async deleteProject(id: string) {
    await this.db.delete(movingProjects).where(eq(movingProjects.id, id));
  }

  // ========================================
  // Moving Tasks
  // ========================================

  async createTask(data: typeof movingTasks.$inferInsert) {
    const [task] = await this.db.insert(movingTasks).values(data).returning();
    return task;
  }

  async getTask(id: string) {
    return await this.db.query.movingTasks.findFirst({
      where: eq(movingTasks.id, id),
      with: {
        project: true,
      },
    });
  }

  async getProjectTasks(projectId: string) {
    return await this.db.query.movingTasks.findMany({
      where: eq(movingTasks.projectId, projectId),
      orderBy: (tasks, { asc }) => [asc(tasks.dueDate), asc(tasks.createdAt)],
    });
  }

  async updateTask(id: string, data: Partial<typeof movingTasks.$inferInsert>) {
    const [updated] = await this.db
      .update(movingTasks)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(movingTasks.id, id))
      .returning();
    return updated;
  }

  async completeTask(id: string, completedBy?: string) {
    return await this.updateTask(id, {
      isCompleted: true,
      completedAt: new Date(),
      completedBy,
    });
  }

  async uncompleteTask(id: string) {
    return await this.updateTask(id, {
      isCompleted: false,
      completedAt: null,
      completedBy: null,
    });
  }

  async deleteTask(id: string) {
    await this.db.delete(movingTasks).where(eq(movingTasks.id, id));
  }

  // ========================================
  // Helpers
  // ========================================

  /**
   * Create a new moving project with default tasks
   */
  async createProjectWithDefaultTasks(data: {
    userId: string;
    name: string;
    description?: string;
    fromLocationId?: string;
    toLocationId?: string;
    moveDate?: string;
  }) {
    const project = await this.createProject({
      ...data,
      status: 'planning',
    });

    // Create default task categories
    const defaultTasks = [
      // Planning tasks
      { title: 'Research moving companies', category: 'logistics', priority: 'high' as const },
      { title: 'Get moving quotes', category: 'logistics', priority: 'high' as const },
      { title: 'Reserve moving truck/movers', category: 'logistics', priority: 'high' as const },
      { title: 'Create inventory list', category: 'packing', priority: 'medium' as const },

      // Packing tasks
      { title: 'Order packing supplies', category: 'packing', priority: 'high' as const },
      { title: 'Label all boxes', category: 'packing', priority: 'medium' as const },
      { title: 'Pack non-essentials', category: 'packing', priority: 'medium' as const },
      { title: 'Pack essentials bag', category: 'packing', priority: 'high' as const },

      // Utilities and services
      { title: 'Schedule utility disconnection', category: 'utilities', priority: 'high' as const },
      { title: 'Schedule utility connection', category: 'utilities', priority: 'high' as const },
      { title: 'Update mailing address', category: 'utilities', priority: 'medium' as const },
      { title: 'Transfer/cancel subscriptions', category: 'utilities', priority: 'low' as const },

      // Cleaning
      { title: 'Deep clean old property', category: 'cleaning', priority: 'medium' as const },
      {
        title: 'Clean new property before move-in',
        category: 'cleaning',
        priority: 'medium' as const,
      },
    ];

    for (const taskData of defaultTasks) {
      await this.createTask({
        projectId: project.id,
        ...taskData,
      });
    }

    return project;
  }

  /**
   * Get project progress (% of tasks completed)
   */
  async getProjectProgress(projectId: string): Promise<number> {
    const tasks = await this.getProjectTasks(projectId);
    if (tasks.length === 0) return 0;

    const completedCount = tasks.filter((t) => t.isCompleted).length;
    return Math.round((completedCount / tasks.length) * 100);
  }

  // ========================================
  // Move Reminder Prompts
  // ========================================

  /**
   * Snooze move reminder prompts for 1 day
   */
  async snoozePrompt(projectId: string): Promise<void> {
    const snoozeUntil = new Date();
    snoozeUntil.setDate(snoozeUntil.getDate() + 1);

    await this.db
      .update(movingProjects)
      .set({
        promptSnoozedUntil: snoozeUntil,
        updatedAt: new Date(),
      })
      .where(eq(movingProjects.id, projectId));
  }

  /**
   * Dismiss move reminder prompts permanently for this project
   */
  async dismissPrompt(projectId: string): Promise<void> {
    await this.db
      .update(movingProjects)
      .set({
        promptDismissedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(movingProjects.id, projectId));
  }

  /**
   * Get active projects that need move reminder prompts
   * Returns projects with move dates that are within the prompt window
   * and haven't been dismissed or are past their snooze period
   */
  async getProjectsNeedingReminders(userId: string): Promise<typeof movingProjects.$inferSelect[]> {
    const now = new Date();

    // Get all active projects with move dates
    const projects = await this.db.query.movingProjects.findMany({
      where: and(
        eq(movingProjects.userId, userId),
        eq(movingProjects.isArchived, false)
      ),
    });

    // Filter to projects that should show prompts
    return projects.filter((project) => {
      // Must have a move date
      if (!project.moveDate) {
        return false;
      }

      // Must not be permanently dismissed
      if (project.promptDismissedAt) {
        return false;
      }

      // Must not be snoozed
      if (project.promptSnoozedUntil && project.promptSnoozedUntil > now) {
        return false;
      }

      // Must be completed or cancelled
      if (project.status === 'completed' || project.status === 'cancelled') {
        return false;
      }

      // Check if within prompt window (14 days or less)
      const moveDate = new Date(project.moveDate);
      const diffDays = Math.floor((moveDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      return diffDays >= 0 && diffDays <= 14;
    });
  }

  // ========================================
  // Supply List Generation
  // ========================================

  /**
   * Generate a supply list based on the number of items at a location
   * Uses industry-standard estimates for moving supplies
   */
  async generateSupplyList(userId: string, fromLocationId?: string): Promise<SupplyList> {
    // Count items at the source location
    let itemCount = 0;

    if (fromLocationId) {
      const [result] = await this.db
        .select({ count: count() })
        .from(items)
        .where(and(eq(items.userId, userId), eq(items.currentLocationId, fromLocationId)));
      itemCount = result?.count ?? 0;
    } else {
      // If no location specified, count all user's active items
      const [result] = await this.db
        .select({ count: count() })
        .from(items)
        .where(eq(items.userId, userId));
      itemCount = result?.count ?? 0;
    }

    return this.calculateSuppliesForItemCount(itemCount);
  }

  /**
   * Calculate supplies needed based on item count
   * Uses typical moving industry estimates
   */
  calculateSuppliesForItemCount(itemCount: number): SupplyList {
    // Estimate: ~3-5 items per small box, ~5-8 per medium, ~8-12 per large
    // Rough distribution: 30% small, 40% medium, 30% large
    const estimatedTotalBoxes = Math.max(1, Math.ceil(itemCount / 5));
    const smallBoxes = Math.ceil(estimatedTotalBoxes * 0.3);
    const mediumBoxes = Math.ceil(estimatedTotalBoxes * 0.4);
    const largeBoxes = Math.ceil(estimatedTotalBoxes * 0.3);

    const supplies: SupplyItem[] = [
      // Boxes
      {
        name: 'Small Boxes (16x12x12)',
        quantity: smallBoxes,
        category: 'boxes',
        notes: 'For books, heavy items, fragile items',
      },
      {
        name: 'Medium Boxes (18x18x16)',
        quantity: mediumBoxes,
        category: 'boxes',
        notes: 'For kitchen items, clothes, general items',
      },
      {
        name: 'Large Boxes (24x18x18)',
        quantity: largeBoxes,
        category: 'boxes',
        notes: 'For pillows, linens, light bulky items',
      },
      // Packing materials - scale with box count
      {
        name: 'Packing Paper (lbs)',
        quantity: Math.max(5, Math.ceil(estimatedTotalBoxes * 0.5)),
        category: 'packing',
        notes: 'For wrapping fragile items',
      },
      {
        name: 'Bubble Wrap (ft)',
        quantity: Math.max(10, estimatedTotalBoxes * 3),
        category: 'packing',
        notes: 'For extra protection on fragile items',
      },
      {
        name: 'Packing Tape Rolls',
        quantity: Math.max(2, Math.ceil(estimatedTotalBoxes / 10)),
        category: 'packing',
      },
      // Tools
      {
        name: 'Tape Dispenser',
        quantity: 1,
        category: 'tools',
      },
      {
        name: 'Box Cutter',
        quantity: 2,
        category: 'tools',
      },
      {
        name: 'Permanent Markers',
        quantity: 4,
        category: 'tools',
        notes: 'For labeling boxes',
      },
      // Miscellaneous
      {
        name: 'Moving Labels/Stickers',
        quantity: Math.max(20, estimatedTotalBoxes * 2),
        category: 'miscellaneous',
        notes: 'Color-coded by room',
      },
      {
        name: 'Furniture Pads',
        quantity: Math.max(4, Math.ceil(itemCount / 20)),
        category: 'miscellaneous',
        notes: 'For protecting furniture',
      },
      {
        name: 'Stretch Wrap Roll',
        quantity: Math.max(1, Math.ceil(itemCount / 50)),
        category: 'miscellaneous',
        notes: 'For bundling and protecting',
      },
    ];

    return {
      totalItems: itemCount,
      supplies,
      estimatedBoxes: {
        small: smallBoxes,
        medium: mediumBoxes,
        large: largeBoxes,
      },
    };
  }
}

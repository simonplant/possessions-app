import { Database } from '@/db/client';
import { movingProjects, movingTasks, MovingProjectStatus } from '@/db/schema/moving-projects';
import { eq, and, desc } from 'drizzle-orm';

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
    const [project] = await this.db
      .insert(movingProjects)
      .values(data)
      .returning();
    return project;
  }

  async getProject(id: string) {
    return await this.db.query.movingProjects.findFirst({
      where: eq(movingProjects.id, id),
      with: {
        fromProperty: true,
        toProperty: true,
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
        fromProperty: true,
        toProperty: true,
        tasks: true,
      },
      orderBy: [desc(movingProjects.createdAt)],
    });
  }

  async getActiveProjects(userId: string) {
    return await this.db.query.movingProjects.findMany({
      where: and(
        eq(movingProjects.userId, userId),
        eq(movingProjects.isArchived, false)
      ),
      with: {
        fromProperty: true,
        toProperty: true,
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
    const [task] = await this.db
      .insert(movingTasks)
      .values(data)
      .returning();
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
    fromPropertyId?: string;
    toPropertyId?: string;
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
      { title: 'Clean new property before move-in', category: 'cleaning', priority: 'medium' as const },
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
}

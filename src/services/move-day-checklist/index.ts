import { Database } from '@/db/client';
import { movingProjects, movingTasks } from '@/db/schema/moving-projects';
import { containers } from '@/db/schema/containers';
import { eq, and, like, or } from 'drizzle-orm';

/**
 * Move day checklist item types
 */
export type ChecklistItemType =
  | 'essentials_box'
  | 'utility_shutoff'
  | 'key_handoff'
  | 'loading_priority'
  | 'task';

export type ChecklistItemPriority = 'critical' | 'high' | 'medium' | 'low';

/**
 * A move day checklist item
 */
export interface MoveDayChecklistItem {
  id: string;
  type: ChecklistItemType;
  title: string;
  description?: string;
  priority: ChecklistItemPriority;
  loadingOrder?: number;
  isCompleted: boolean;
  completedAt?: Date;
  containerId?: string;
  containerName?: string;
  taskId?: string;
}

/**
 * Complete checklist for move day
 */
export interface MoveDayChecklist {
  projectId: string;
  projectName: string;
  moveDate?: string;
  isMoveDay: boolean;
  items: MoveDayChecklistItem[];
  completedCount: number;
  totalCount: number;
  progress: number;
}

/**
 * Pagination options
 */
export interface PaginationOptions {
  page?: number;
  limit?: number;
}

/**
 * Paginated response
 */
export interface PaginatedChecklist extends MoveDayChecklist {
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasMore: boolean;
  };
}

/**
 * Checklist state for persistence
 */
export interface ChecklistState {
  projectId: string;
  completedItemIds: string[];
  lastUpdated: Date;
}

/**
 * MoveDayChecklistService
 *
 * Generates and manages move day checklists with:
 * - Essentials box location reminders
 * - Utility shutoff and key handoff reminders
 * - Loading priority ordering
 * - Completion tracking
 * - State persistence
 */
export class MoveDayChecklistService {
  constructor(private db: Database) {}

  /**
   * Generate a move day checklist from a project
   */
  async generateChecklist(
    projectId: string,
    userId: string,
    options?: PaginationOptions
  ): Promise<PaginatedChecklist> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
      with: {
        tasks: true,
        fromLocation: true,
      },
    });

    if (!project) {
      // Return empty checklist with pagination for non-existent project
      return this.createEmptyPaginatedChecklist(projectId, options);
    }

    const items: MoveDayChecklistItem[] = [];

    // 1. Find essentials containers
    const essentialsContainers = await this.findEssentialsContainers(userId);
    for (const container of essentialsContainers) {
      items.push({
        id: `essentials-${container.id}`,
        type: 'essentials_box',
        title: `Locate essentials box: ${container.name}`,
        description: container.description || 'Keep this accessible - do not load until last',
        priority: 'critical',
        loadingOrder: 999, // Load last
        isCompleted: false,
        containerId: container.id,
        containerName: container.name,
      });
    }

    // 2. Add utility shutoff reminders
    items.push({
      id: `utility-gas-${projectId}`,
      type: 'utility_shutoff',
      title: 'Confirm gas shutoff scheduled',
      description: 'Verify gas company will disconnect after move',
      priority: 'high',
      isCompleted: false,
    });

    items.push({
      id: `utility-electric-${projectId}`,
      type: 'utility_shutoff',
      title: 'Confirm electricity transfer',
      description: 'Verify electric service transfer date',
      priority: 'high',
      isCompleted: false,
    });

    items.push({
      id: `utility-water-${projectId}`,
      type: 'utility_shutoff',
      title: 'Confirm water service',
      description: 'Verify water service transfer or final reading',
      priority: 'high',
      isCompleted: false,
    });

    items.push({
      id: `utility-internet-${projectId}`,
      type: 'utility_shutoff',
      title: 'Confirm internet/cable transfer',
      description: 'Verify internet service cancellation or transfer',
      priority: 'medium',
      isCompleted: false,
    });

    // 3. Add key handoff reminders
    items.push({
      id: `keys-old-${projectId}`,
      type: 'key_handoff',
      title: 'Return old property keys',
      description: 'Return all keys, garage remotes, and access cards',
      priority: 'high',
      isCompleted: false,
    });

    items.push({
      id: `keys-new-${projectId}`,
      type: 'key_handoff',
      title: 'Collect new property keys',
      description: 'Get all keys, codes, and access information',
      priority: 'high',
      isCompleted: false,
    });

    // 4. Add loading priority items from containers
    const loadingContainers = await this.getContainersForLoading(userId, project.fromLocationId);
    let loadingOrder = 1;
    for (const container of loadingContainers) {
      // Skip essentials containers - they're handled separately
      if (this.isEssentialsContainer(container.name)) continue;

      items.push({
        id: `load-${container.id}`,
        type: 'loading_priority',
        title: `Load: ${container.name}`,
        description: container.description || undefined,
        priority: this.getContainerPriority(container),
        loadingOrder: loadingOrder++,
        isCompleted: false,
        containerId: container.id,
        containerName: container.name,
      });
    }

    // 5. Include incomplete move-day relevant tasks
    const moveDayTasks = project.tasks?.filter(
      (task) => !task.isCompleted && this.isMoveDayTask(task.category || '')
    );

    for (const task of moveDayTasks || []) {
      items.push({
        id: `task-${task.id}`,
        type: 'task',
        title: task.title,
        description: task.description || undefined,
        priority: this.mapTaskPriority(task.priority || 'medium'),
        isCompleted: task.isCompleted,
        completedAt: task.completedAt || undefined,
        taskId: task.id,
      });
    }

    // Sort items by priority and loading order
    items.sort((a, b) => {
      const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      const aPriority = priorityOrder[a.priority];
      const bPriority = priorityOrder[b.priority];

      if (aPriority !== bPriority) return aPriority - bPriority;

      // Within same priority, sort by loading order if available
      if (a.loadingOrder !== undefined && b.loadingOrder !== undefined) {
        return a.loadingOrder - b.loadingOrder;
      }

      return 0;
    });

    const completedCount = items.filter((i) => i.isCompleted).length;
    const isMoveDay = this.checkIsMoveDay(project.moveDate);

    const checklist: MoveDayChecklist = {
      projectId: project.id,
      projectName: project.name,
      moveDate: project.moveDate || undefined,
      isMoveDay,
      items,
      completedCount,
      totalCount: items.length,
      progress: items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0,
    };

    return this.paginateChecklist(checklist, options);
  }

  /**
   * Mark a checklist item as complete
   */
  async completeItem(
    projectId: string,
    itemId: string,
    userId: string
  ): Promise<{ success: boolean; item?: MoveDayChecklistItem }> {
    // If it's a task, update the underlying task
    if (itemId.startsWith('task-')) {
      const taskId = itemId.replace('task-', '');
      const task = await this.db.query.movingTasks.findFirst({
        where: eq(movingTasks.id, taskId),
        with: { project: true },
      });

      if (!task || task.project?.userId !== userId) {
        return { success: false };
      }

      await this.db
        .update(movingTasks)
        .set({
          isCompleted: true,
          completedAt: new Date(),
          completedBy: userId,
          updatedAt: new Date(),
        })
        .where(eq(movingTasks.id, taskId));

      return {
        success: true,
        item: {
          id: itemId,
          type: 'task',
          title: task.title,
          priority: this.mapTaskPriority(task.priority || 'medium'),
          isCompleted: true,
          completedAt: new Date(),
          taskId,
        },
      };
    }

    // For non-task items, we store completion state in a different way
    // These are generated items that don't have a backing database record
    // The state is tracked via the getChecklistState/saveChecklistState methods
    return { success: true };
  }

  /**
   * Mark a checklist item as incomplete
   */
  async uncompleteItem(
    projectId: string,
    itemId: string,
    userId: string
  ): Promise<{ success: boolean }> {
    if (itemId.startsWith('task-')) {
      const taskId = itemId.replace('task-', '');
      const task = await this.db.query.movingTasks.findFirst({
        where: eq(movingTasks.id, taskId),
        with: { project: true },
      });

      if (!task || task.project?.userId !== userId) {
        return { success: false };
      }

      await this.db
        .update(movingTasks)
        .set({
          isCompleted: false,
          completedAt: null,
          completedBy: null,
          updatedAt: new Date(),
        })
        .where(eq(movingTasks.id, taskId));
    }

    return { success: true };
  }

  /**
   * Get checklist state for persistence across restarts
   */
  async getChecklistState(projectId: string, userId: string): Promise<ChecklistState | null> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) return null;

    // Get completed task IDs
    const tasks = await this.db.query.movingTasks.findMany({
      where: and(eq(movingTasks.projectId, projectId), eq(movingTasks.isCompleted, true)),
    });

    const completedItemIds = tasks.map((t) => `task-${t.id}`);

    // For generated items (utilities, keys, etc.), we store state in project notes
    // This is a simple approach that doesn't require schema changes
    const savedState = this.parseChecklistStateFromNotes(project.notes);
    if (savedState) {
      completedItemIds.push(...savedState);
    }

    return {
      projectId,
      completedItemIds,
      lastUpdated: project.updatedAt || new Date(),
    };
  }

  /**
   * Save checklist state for non-task items
   */
  async saveChecklistState(
    projectId: string,
    userId: string,
    completedItemIds: string[]
  ): Promise<boolean> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) return false;

    // Filter to only non-task items (generated items)
    const generatedItemIds = completedItemIds.filter((id) => !id.startsWith('task-'));

    // Store in notes as JSON marker
    const stateMarker = `[CHECKLIST_STATE:${JSON.stringify(generatedItemIds)}]`;

    // Preserve existing notes, replace or append state marker
    let newNotes = project.notes || '';
    const stateRegex = /\[CHECKLIST_STATE:.*?\]/;
    if (stateRegex.test(newNotes)) {
      newNotes = newNotes.replace(stateRegex, stateMarker);
    } else {
      newNotes = newNotes ? `${newNotes}\n${stateMarker}` : stateMarker;
    }

    await this.db
      .update(movingProjects)
      .set({ notes: newNotes, updatedAt: new Date() })
      .where(eq(movingProjects.id, projectId));

    return true;
  }

  /**
   * Apply saved state to checklist items
   */
  async applyChecklistState(
    checklist: MoveDayChecklist,
    userId: string
  ): Promise<MoveDayChecklist> {
    const state = await this.getChecklistState(checklist.projectId, userId);
    if (!state) return checklist;

    const updatedItems = checklist.items.map((item) => ({
      ...item,
      isCompleted: state.completedItemIds.includes(item.id) || item.isCompleted,
    }));

    const completedCount = updatedItems.filter((i) => i.isCompleted).length;

    return {
      ...checklist,
      items: updatedItems,
      completedCount,
      progress:
        updatedItems.length > 0 ? Math.round((completedCount / updatedItems.length) * 100) : 0,
    };
  }

  /**
   * Check if today is move day
   */
  checkIsMoveDay(moveDate?: string | Date | null): boolean {
    if (!moveDate) return false;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const move = new Date(moveDate);
    move.setHours(0, 0, 0, 0);

    return today.getTime() === move.getTime();
  }

  /**
   * Get projects with move day today (for notifications)
   */
  async getMoveDayProjects(userId: string): Promise<{ id: string; name: string }[]> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const projects = await this.db.query.movingProjects.findMany({
      where: and(eq(movingProjects.userId, userId), eq(movingProjects.isArchived, false)),
    });

    return projects
      .filter((p) => {
        if (!p.moveDate) return false;
        const moveDate = new Date(p.moveDate);
        moveDate.setHours(0, 0, 0, 0);
        return moveDate.getTime() === today.getTime();
      })
      .map((p) => ({ id: p.id, name: p.name }));
  }

  // ========================================
  // Private Helpers
  // ========================================

  private async findEssentialsContainers(
    userId: string
  ): Promise<{ id: string; name: string; description: string | null }[]> {
    // Find containers with "essentials" in the name
    const results = await this.db.query.containers.findMany({
      where: and(
        eq(containers.userId, userId),
        or(
          like(containers.name, '%essentials%'),
          like(containers.name, '%Essentials%'),
          like(containers.name, '%ESSENTIALS%'),
          like(containers.name, '%essential%'),
          like(containers.name, '%Essential%')
        )
      ),
    });

    return results.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
    }));
  }

  private async getContainersForLoading(
    userId: string,
    fromLocationId?: string | null
  ): Promise<{ id: string; name: string; description: string | null; isSealed: boolean }[]> {
    const whereClause = fromLocationId
      ? and(eq(containers.userId, userId), eq(containers.currentLocationId, fromLocationId))
      : eq(containers.userId, userId);

    const results = await this.db.query.containers.findMany({
      where: whereClause,
      orderBy: (c, { asc }) => [asc(c.name)],
    });

    return results.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      isSealed: c.isSealed,
    }));
  }

  private isEssentialsContainer(name: string): boolean {
    const lowerName = name.toLowerCase();
    return lowerName.includes('essential');
  }

  private getContainerPriority(container: {
    isSealed: boolean;
    name: string;
  }): ChecklistItemPriority {
    const lowerName = container.name.toLowerCase();

    // Fragile items are high priority (load carefully)
    if (lowerName.includes('fragile') || lowerName.includes('glass')) {
      return 'high';
    }

    // Heavy items are medium priority (load first for weight distribution)
    if (lowerName.includes('heavy') || lowerName.includes('books')) {
      return 'medium';
    }

    return 'low';
  }

  private isMoveDayTask(category: string): boolean {
    const moveDayCategories = ['logistics', 'utilities', 'cleaning'];
    return moveDayCategories.includes(category);
  }

  private mapTaskPriority(priority: string): ChecklistItemPriority {
    switch (priority) {
      case 'high':
        return 'high';
      case 'medium':
        return 'medium';
      case 'low':
        return 'low';
      default:
        return 'medium';
    }
  }

  private parseChecklistStateFromNotes(notes?: string | null): string[] | null {
    if (!notes) return null;

    // Match the JSON array inside CHECKLIST_STATE - need to handle nested brackets
    const match = notes.match(/\[CHECKLIST_STATE:(\[.*?\])\]/);
    if (!match) return null;

    try {
      return JSON.parse(match[1]);
    } catch {
      return null;
    }
  }

  private createEmptyPaginatedChecklist(
    projectId: string,
    options?: PaginationOptions
  ): PaginatedChecklist {
    const page = options?.page || 1;
    const limit = options?.limit || 50;

    return {
      projectId,
      projectName: '',
      moveDate: undefined,
      isMoveDay: false,
      items: [],
      completedCount: 0,
      totalCount: 0,
      progress: 0,
      pagination: {
        page,
        limit,
        totalItems: 0,
        totalPages: 0,
        hasMore: false,
      },
    };
  }

  private paginateChecklist(
    checklist: MoveDayChecklist,
    options?: PaginationOptions
  ): PaginatedChecklist {
    const page = options?.page || 1;
    const limit = options?.limit || 50;
    const totalItems = checklist.items.length;
    const totalPages = Math.ceil(totalItems / limit);

    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;
    const paginatedItems = checklist.items.slice(startIndex, endIndex);

    return {
      ...checklist,
      items: paginatedItems,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
        hasMore: page < totalPages,
      },
    };
  }
}

import { eq, and, desc, sql } from 'drizzle-orm';
import type { Database } from '@/db/client';
import {
  projects,
  projectItems,
  ProjectType,
  ProjectStatus,
  type Project,
  type NewProject,
  type ProjectItem,
} from '@/db/schema/projects';
import { items } from '@/db/schema/items';
import { HistoryService } from '@/services/history';

/**
 * Validation error with field-level details
 */
export interface ValidationError {
  field: string;
  message: string;
}

/**
 * Result type for service operations
 */
export type ServiceResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; validationErrors?: ValidationError[] };

/**
 * Project with items for responses
 */
export interface ProjectWithItems extends Project {
  items: Array<{
    id: string;
    itemId: string;
    isProcessed: boolean;
    processedAt: Date | null;
    notes: string | null;
    addedAt: Date;
    item?: {
      id: string;
      name: string;
      category: string | null;
      state: string;
    };
  }>;
}

/**
 * Project progress information
 */
export interface ProjectProgress {
  totalItems: number;
  processedItems: number;
  percentage: number;
}

/**
 * ProjectsService
 *
 * C3-001: Collections/Projects service - Group items for workflows
 * Supports project types: move, declutter, audit
 */
export class ProjectsService {
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  // ========================================
  // Validation Helpers
  // ========================================

  private validateProjectInput(
    data: {
      name?: string;
      type?: string;
      userId?: string;
      status?: string;
    },
    isCreate = true
  ): ValidationError[] {
    const errors: ValidationError[] = [];

    if (isCreate) {
      if (!data.name || data.name.trim() === '') {
        errors.push({ field: 'name', message: 'Name is required' });
      }
      if (!data.type) {
        errors.push({ field: 'type', message: 'Type is required' });
      } else if (!Object.values(ProjectType).includes(data.type as ProjectType)) {
        errors.push({
          field: 'type',
          message: `Type must be one of: ${Object.values(ProjectType).join(', ')}`,
        });
      }
      if (!data.userId) {
        errors.push({ field: 'userId', message: 'User ID is required' });
      }
    }

    if (data.name !== undefined && data.name.length > 255) {
      errors.push({ field: 'name', message: 'Name must be 255 characters or less' });
    }

    if (
      data.status !== undefined &&
      !Object.values(ProjectStatus).includes(data.status as ProjectStatus)
    ) {
      errors.push({
        field: 'status',
        message: `Status must be one of: ${Object.values(ProjectStatus).join(', ')}`,
      });
    }

    return errors;
  }

  // ========================================
  // Project CRUD Operations
  // ========================================

  /**
   * Create a new project
   */
  async createProject(data: {
    userId: string;
    name: string;
    type: ProjectType;
    description?: string;
    metadata?: Record<string, unknown>;
  }): Promise<ServiceResult<Project>> {
    const validationErrors = this.validateProjectInput(data, true);
    if (validationErrors.length > 0) {
      return {
        success: false,
        error: 'Validation failed',
        validationErrors,
      };
    }

    try {
      const [project] = await this.db
        .insert(projects)
        .values({
          userId: data.userId,
          name: data.name.trim(),
          type: data.type,
          description: data.description,
          status: 'active',
          metadata: data.metadata ? JSON.stringify(data.metadata) : null,
          totalItems: 0,
          processedItems: 0,
        })
        .returning();

      return { success: true, data: project };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create project',
      };
    }
  }

  /**
   * Get a project by ID
   */
  async getProject(projectId: string): Promise<ServiceResult<ProjectWithItems | null>> {
    try {
      const project = await this.db.query.projects.findFirst({
        where: eq(projects.id, projectId),
        with: {
          projectItems: {
            with: {
              item: {
                columns: {
                  id: true,
                  name: true,
                  category: true,
                  state: true,
                },
              },
            },
          },
        },
      });

      if (!project) {
        return { success: true, data: null };
      }

      // Transform to expected format
      const projectWithItems: ProjectWithItems = {
        ...project,
        items: project.projectItems.map((pi) => ({
          id: pi.id,
          itemId: pi.itemId,
          isProcessed: pi.isProcessed,
          processedAt: pi.processedAt,
          notes: pi.notes,
          addedAt: pi.addedAt,
          item: pi.item,
        })),
      };

      return { success: true, data: projectWithItems };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get project',
      };
    }
  }

  /**
   * Get projects for a user
   */
  async getUserProjects(
    userId: string,
    options?: {
      includeArchived?: boolean;
      type?: ProjectType;
      status?: ProjectStatus;
    }
  ): Promise<ServiceResult<Project[]>> {
    try {
      const conditions = [eq(projects.userId, userId)];

      if (!options?.includeArchived) {
        conditions.push(eq(projects.isArchived, false));
      }

      if (options?.type) {
        conditions.push(eq(projects.type, options.type));
      }

      if (options?.status) {
        conditions.push(eq(projects.status, options.status));
      }

      const userProjects = await this.db
        .select()
        .from(projects)
        .where(and(...conditions))
        .orderBy(desc(projects.createdAt));

      return { success: true, data: userProjects };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get user projects',
      };
    }
  }

  /**
   * Update a project
   */
  async updateProject(
    projectId: string,
    data: Partial<Pick<Project, 'name' | 'description' | 'status' | 'metadata'>>
  ): Promise<ServiceResult<Project>> {
    const validationErrors = this.validateProjectInput(data, false);
    if (validationErrors.length > 0) {
      return {
        success: false,
        error: 'Validation failed',
        validationErrors,
      };
    }

    try {
      const updateData: Record<string, unknown> = {
        updatedAt: new Date(),
      };

      if (data.name !== undefined) {
        updateData.name = data.name.trim();
      }
      if (data.description !== undefined) {
        updateData.description = data.description;
      }
      if (data.status !== undefined) {
        updateData.status = data.status;
        if (data.status === 'completed') {
          updateData.completedAt = new Date();
        }
      }
      if (data.metadata !== undefined) {
        updateData.metadata =
          typeof data.metadata === 'string' ? data.metadata : JSON.stringify(data.metadata);
      }

      const [updated] = await this.db
        .update(projects)
        .set(updateData)
        .where(eq(projects.id, projectId))
        .returning();

      if (!updated) {
        return { success: false, error: 'Project not found' };
      }

      return { success: true, data: updated };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update project',
      };
    }
  }

  /**
   * Delete a project
   */
  async deleteProject(projectId: string): Promise<ServiceResult<void>> {
    try {
      const result = await this.db.delete(projects).where(eq(projects.id, projectId)).returning();

      if (result.length === 0) {
        return { success: false, error: 'Project not found' };
      }

      return { success: true, data: undefined };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete project',
      };
    }
  }

  // ========================================
  // Item Management
  // ========================================

  /**
   * Add an item to a project
   */
  async addItemToProject(
    projectId: string,
    itemId: string,
    actorId?: string,
    notes?: string
  ): Promise<ServiceResult<ProjectItem>> {
    try {
      // Check if project exists
      const project = await this.db
        .select()
        .from(projects)
        .where(eq(projects.id, projectId))
        .limit(1);

      if (project.length === 0) {
        return { success: false, error: 'Project not found' };
      }

      // Check if item exists
      const item = await this.db.select().from(items).where(eq(items.id, itemId)).limit(1);

      if (item.length === 0) {
        return { success: false, error: 'Item not found' };
      }

      // Check if item is already in project
      const existing = await this.db
        .select()
        .from(projectItems)
        .where(and(eq(projectItems.projectId, projectId), eq(projectItems.itemId, itemId)))
        .limit(1);

      if (existing.length > 0) {
        return { success: false, error: 'Item is already in this project' };
      }

      // Add item to project
      const [projectItem] = await this.db
        .insert(projectItems)
        .values({
          projectId,
          itemId,
          notes,
          isProcessed: false,
        })
        .returning();

      // Update project total count
      await this.db
        .update(projects)
        .set({
          totalItems: sql`${projects.totalItems} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId));

      // Log to history
      if (actorId) {
        await this.historyService.recordEvent({
          itemId,
          eventType: 'state_changed',
          actorId,
          metadata: {
            action: 'added_to_project',
            projectId,
            projectType: project[0].type,
            projectName: project[0].name,
          },
          notes: `Added to project: ${project[0].name}`,
        });
      }

      return { success: true, data: projectItem };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to add item to project',
      };
    }
  }

  /**
   * Remove an item from a project
   */
  async removeItemFromProject(
    projectId: string,
    itemId: string,
    actorId?: string
  ): Promise<ServiceResult<void>> {
    try {
      // Get project for history logging
      const project = await this.db
        .select()
        .from(projects)
        .where(eq(projects.id, projectId))
        .limit(1);

      if (project.length === 0) {
        return { success: false, error: 'Project not found' };
      }

      // Get project item to check if it was processed
      const projectItem = await this.db
        .select()
        .from(projectItems)
        .where(and(eq(projectItems.projectId, projectId), eq(projectItems.itemId, itemId)))
        .limit(1);

      if (projectItem.length === 0) {
        return { success: false, error: 'Item not in project' };
      }

      const wasProcessed = projectItem[0].isProcessed;

      // Remove item from project
      await this.db
        .delete(projectItems)
        .where(and(eq(projectItems.projectId, projectId), eq(projectItems.itemId, itemId)));

      // Update project counts
      await this.db
        .update(projects)
        .set({
          totalItems: sql`GREATEST(${projects.totalItems} - 1, 0)`,
          processedItems: wasProcessed
            ? sql`GREATEST(${projects.processedItems} - 1, 0)`
            : projects.processedItems,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId));

      // Log to history
      if (actorId) {
        await this.historyService.recordEvent({
          itemId,
          eventType: 'state_changed',
          actorId,
          metadata: {
            action: 'removed_from_project',
            projectId,
            projectType: project[0].type,
            projectName: project[0].name,
          },
          notes: `Removed from project: ${project[0].name}`,
        });
      }

      return { success: true, data: undefined };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to remove item from project',
      };
    }
  }

  /**
   * Mark an item as processed in a project
   */
  async markItemProcessed(
    projectId: string,
    itemId: string,
    actorId?: string,
    notes?: string
  ): Promise<ServiceResult<ProjectItem>> {
    try {
      // Get project item
      const [projectItem] = await this.db
        .select()
        .from(projectItems)
        .where(and(eq(projectItems.projectId, projectId), eq(projectItems.itemId, itemId)))
        .limit(1);

      if (!projectItem) {
        return { success: false, error: 'Item not in project' };
      }

      if (projectItem.isProcessed) {
        return { success: false, error: 'Item is already processed' };
      }

      // Update project item
      const [updated] = await this.db
        .update(projectItems)
        .set({
          isProcessed: true,
          processedAt: new Date(),
          notes: notes || projectItem.notes,
        })
        .where(eq(projectItems.id, projectItem.id))
        .returning();

      // Update project processed count
      await this.db
        .update(projects)
        .set({
          processedItems: sql`${projects.processedItems} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId));

      // Log to history
      if (actorId) {
        const project = await this.db
          .select()
          .from(projects)
          .where(eq(projects.id, projectId))
          .limit(1);

        await this.historyService.recordEvent({
          itemId,
          eventType: 'state_changed',
          actorId,
          metadata: {
            action: 'processed_in_project',
            projectId,
            projectType: project[0]?.type,
            projectName: project[0]?.name,
          },
          notes: notes || `Processed in project: ${project[0]?.name}`,
        });
      }

      return { success: true, data: updated };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to mark item as processed',
      };
    }
  }

  // ========================================
  // Progress Tracking
  // ========================================

  /**
   * Get project progress
   */
  async getProjectProgress(projectId: string): Promise<ServiceResult<ProjectProgress>> {
    try {
      const [project] = await this.db
        .select({
          totalItems: projects.totalItems,
          processedItems: projects.processedItems,
        })
        .from(projects)
        .where(eq(projects.id, projectId))
        .limit(1);

      if (!project) {
        return { success: false, error: 'Project not found' };
      }

      const percentage =
        project.totalItems > 0
          ? Math.round((project.processedItems / project.totalItems) * 100)
          : 0;

      return {
        success: true,
        data: {
          totalItems: project.totalItems,
          processedItems: project.processedItems,
          percentage,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get project progress',
      };
    }
  }

  // ========================================
  // Archival
  // ========================================

  /**
   * Archive a project
   */
  async archiveProject(projectId: string): Promise<ServiceResult<Project>> {
    try {
      const [updated] = await this.db
        .update(projects)
        .set({
          isArchived: true,
          archivedAt: new Date(),
          status: 'completed',
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId))
        .returning();

      if (!updated) {
        return { success: false, error: 'Project not found' };
      }

      return { success: true, data: updated };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to archive project',
      };
    }
  }

  /**
   * Unarchive a project
   */
  async unarchiveProject(projectId: string): Promise<ServiceResult<Project>> {
    try {
      const [updated] = await this.db
        .update(projects)
        .set({
          isArchived: false,
          archivedAt: null,
          status: 'active',
          completedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId))
        .returning();

      if (!updated) {
        return { success: false, error: 'Project not found' };
      }

      return { success: true, data: updated };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to unarchive project',
      };
    }
  }

  // ========================================
  // Bulk Operations
  // ========================================

  /**
   * Add multiple items to a project
   */
  async addItemsToProject(
    projectId: string,
    itemIds: string[],
    actorId?: string
  ): Promise<ServiceResult<{ added: number; skipped: number }>> {
    try {
      const project = await this.db
        .select()
        .from(projects)
        .where(eq(projects.id, projectId))
        .limit(1);

      if (project.length === 0) {
        return { success: false, error: 'Project not found' };
      }

      let added = 0;
      let skipped = 0;

      for (const itemId of itemIds) {
        const result = await this.addItemToProject(projectId, itemId, actorId);
        if (result.success) {
          added++;
        } else {
          skipped++;
        }
      }

      return { success: true, data: { added, skipped } };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to add items to project',
      };
    }
  }
}

// Re-export types
export { ProjectType, ProjectStatus } from '@/db/schema/projects';
export type { Project, NewProject, ProjectItem } from '@/db/schema/projects';

import { eq, and, lt, gt, desc } from 'drizzle-orm';
import type { Database } from '@/db/client';
import {
  undoOperations,
  UndoOperationType,
  CreateUndoOperation,
  EntityState,
  UndoOperation,
} from '@/db/schema/undo-operations';
import { items, ItemState } from '@/db/schema/items';
import { containers } from '@/db/schema/containers';
import { HistoryService } from '@/services/history';

/**
 * UndoService
 *
 * Tracks reversible operations and provides undo functionality.
 * Operations automatically expire after 24 hours.
 *
 * PRD Requirement: Enable users to undo recent operations within 24 hours.
 *
 * Supported operations:
 * - move: Item moved to new location
 * - unpack: Container unpacked (all items moved)
 * - delete: Item/container deleted
 * - merge: Items merged together
 * - bulk_update: Bulk update to multiple items
 * - bulk_move: Multiple items moved at once
 * - bulk_delete: Multiple items deleted at once
 */
export class UndoService {
  private historyService: HistoryService;
  private static readonly EXPIRATION_HOURS = 24;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  /**
   * Log an undoable operation with pre-change state
   */
  async logOperation(operation: CreateUndoOperation): Promise<UndoOperation> {
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + UndoService.EXPIRATION_HOURS);

    const [undoOp] = await this.db
      .insert(undoOperations)
      .values({
        userId: operation.userId,
        actorId: operation.actorId,
        operationType: operation.operationType,
        primaryEntityType: operation.primaryEntityType,
        primaryEntityId: operation.primaryEntityId,
        previousState: operation.previousState,
        cascadeState: operation.cascadeState,
        metadata: operation.metadata,
        description: operation.description,
        expiresAt,
      })
      .returning();

    return undoOp;
  }

  /**
   * Get a specific undo operation by ID
   */
  async getOperation(operationId: string): Promise<UndoOperation | null> {
    const result = await this.db
      .select()
      .from(undoOperations)
      .where(eq(undoOperations.id, operationId))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Get all pending (not undone, not expired) operations for a user
   */
  async getPendingOperations(userId: string): Promise<UndoOperation[]> {
    const now = new Date();
    return this.db
      .select()
      .from(undoOperations)
      .where(
        and(
          eq(undoOperations.userId, userId),
          eq(undoOperations.undone, false),
          gt(undoOperations.expiresAt, now)
        )
      )
      .orderBy(desc(undoOperations.createdAt));
  }

  /**
   * Get the most recent undoable operation for a user
   */
  async getLastOperation(userId: string): Promise<UndoOperation | null> {
    const now = new Date();
    const result = await this.db
      .select()
      .from(undoOperations)
      .where(
        and(
          eq(undoOperations.userId, userId),
          eq(undoOperations.undone, false),
          gt(undoOperations.expiresAt, now)
        )
      )
      .orderBy(desc(undoOperations.createdAt))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Check if an operation can be undone
   */
  canUndo(operation: UndoOperation): { canUndo: boolean; reason?: string } {
    if (operation.undone) {
      return { canUndo: false, reason: 'Operation has already been undone' };
    }

    if (new Date() > operation.expiresAt) {
      return { canUndo: false, reason: 'Operation has expired (24 hour limit)' };
    }

    return { canUndo: true };
  }

  /**
   * Undo a specific operation by ID
   */
  async undoOperation(
    operationId: string,
    actorId?: string
  ): Promise<{
    success: boolean;
    error?: string;
    restoredEntities?: EntityState[];
  }> {
    const operation = await this.getOperation(operationId);

    if (!operation) {
      return { success: false, error: 'Operation not found' };
    }

    const { canUndo, reason } = this.canUndo(operation);
    if (!canUndo) {
      return { success: false, error: reason };
    }

    // Execute undo based on operation type
    const result = await this.executeUndo(operation, actorId);

    if (result.success) {
      // Mark operation as undone
      await this.db
        .update(undoOperations)
        .set({
          undone: true,
          undoneAt: new Date(),
        })
        .where(eq(undoOperations.id, operationId));
    }

    return result;
  }

  /**
   * Execute the actual undo logic based on operation type
   */
  private async executeUndo(
    operation: UndoOperation,
    actorId?: string
  ): Promise<{
    success: boolean;
    error?: string;
    restoredEntities?: EntityState[];
  }> {
    const restoredEntities: EntityState[] = [];

    try {
      switch (operation.operationType) {
        case UndoOperationType.MOVE:
          await this.undoMove(operation, actorId);
          restoredEntities.push(...operation.previousState);
          break;

        case UndoOperationType.UNPACK:
          await this.undoUnpack(operation, actorId);
          restoredEntities.push(...operation.previousState);
          if (operation.cascadeState) {
            restoredEntities.push(...operation.cascadeState);
          }
          break;

        case UndoOperationType.DELETE:
          await this.undoDelete(operation);
          restoredEntities.push(...operation.previousState);
          break;

        case UndoOperationType.MERGE:
          await this.undoMerge(operation);
          restoredEntities.push(...operation.previousState);
          break;

        case UndoOperationType.BULK_UPDATE:
          await this.undoBulkUpdate(operation);
          restoredEntities.push(...operation.previousState);
          break;

        case UndoOperationType.BULK_MOVE:
          await this.undoBulkMove(operation, actorId);
          restoredEntities.push(...operation.previousState);
          break;

        case UndoOperationType.BULK_DELETE:
          await this.undoBulkDelete(operation);
          restoredEntities.push(...operation.previousState);
          break;

        default:
          return { success: false, error: `Unknown operation type: ${operation.operationType}` };
      }

      return { success: true, restoredEntities };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error during undo';
      return { success: false, error: message };
    }
  }

  /**
   * Undo a move operation - restore item to previous location
   */
  private async undoMove(operation: UndoOperation, actorId?: string): Promise<void> {
    for (const entityState of operation.previousState) {
      if (entityState.entityType === 'item') {
        const data = entityState.data as {
          currentBuildingId?: string;
          currentLocationId?: string;
          currentContainerId?: string;
        };

        // Record history event for the undo move
        await this.historyService.recordMoved({
          itemId: entityState.entityId,
          actorId,
          toBuildingId: data.currentBuildingId || undefined,
          toLocationId: data.currentLocationId || undefined,
          toContainerId: data.currentContainerId || undefined,
          notes: 'Undone by user',
        });

        // Restore item location
        await this.db
          .update(items)
          .set({
            currentBuildingId: data.currentBuildingId || null,
            currentLocationId: data.currentLocationId || null,
            currentContainerId: data.currentContainerId || null,
            updatedAt: new Date(),
          })
          .where(eq(items.id, entityState.entityId));
      } else if (entityState.entityType === 'container') {
        const data = entityState.data as {
          currentBuildingId?: string;
          currentLocationId?: string;
        };

        // Restore container location
        await this.db
          .update(containers)
          .set({
            currentBuildingId: data.currentBuildingId || null,
            currentLocationId: data.currentLocationId || null,
            updatedAt: new Date(),
          })
          .where(eq(containers.id, entityState.entityId));
      }
    }
  }

  /**
   * Undo an unpack operation - restore items to container with PACKED state
   */
  private async undoUnpack(operation: UndoOperation, actorId?: string): Promise<void> {
    // First restore container state
    for (const entityState of operation.previousState) {
      if (entityState.entityType === 'container') {
        const data = entityState.data as Record<string, unknown>;
        await this.db
          .update(containers)
          .set({
            isSealed: (data.isSealed as boolean) ?? false,
            isPacked: (data.isPacked as boolean) ?? false,
            updatedAt: new Date(),
          })
          .where(eq(containers.id, entityState.entityId));
      }
    }

    // Then restore all items that were in the container
    const cascadeState = operation.cascadeState || [];
    for (const entityState of cascadeState) {
      if (entityState.entityType === 'item') {
        const data = entityState.data as {
          currentBuildingId?: string;
          currentLocationId?: string;
          currentContainerId?: string;
          state?: string;
        };

        // Record history event for restore
        await this.historyService.recordPacked({
          itemId: entityState.entityId,
          actorId,
          containerId: data.currentContainerId || '',
          previousState: 'ACTIVE',
        });

        // Restore item to container
        await this.db
          .update(items)
          .set({
            currentBuildingId: data.currentBuildingId || null,
            currentLocationId: data.currentLocationId || null,
            currentContainerId: data.currentContainerId || null,
            state: (data.state as 'PACKED') || 'PACKED',
            updatedAt: new Date(),
          })
          .where(eq(items.id, entityState.entityId));
      }
    }
  }

  /**
   * Undo a delete operation - restore the entity
   * Note: For items, we use soft delete pattern (state = DISPOSED), so undo restores state
   */
  private async undoDelete(operation: UndoOperation): Promise<void> {
    for (const entityState of operation.previousState) {
      if (entityState.entityType === 'item') {
        const data = entityState.data as Record<string, unknown>;

        // Restore item - this reinserts if hard deleted or restores state if soft deleted
        await this.db
          .update(items)
          .set({
            state: (data.state as ItemState) || ItemState.ACTIVE,
            currentBuildingId: (data.currentBuildingId as string) || null,
            currentLocationId: (data.currentLocationId as string) || null,
            currentContainerId: (data.currentContainerId as string) || null,
            disposedAt: null,
            disposalMethod: null,
            disposalNotes: null,
            updatedAt: new Date(),
          })
          .where(eq(items.id, entityState.entityId));
      } else if (entityState.entityType === 'container') {
        const data = entityState.data as Record<string, unknown>;

        await this.db
          .update(containers)
          .set({
            currentBuildingId: (data.currentBuildingId as string) || null,
            currentLocationId: (data.currentLocationId as string) || null,
            isSealed: (data.isSealed as boolean) ?? false,
            isPacked: (data.isPacked as boolean) ?? false,
            updatedAt: new Date(),
          })
          .where(eq(containers.id, entityState.entityId));
      }
    }
  }

  /**
   * Undo a merge operation - restore original items
   */
  private async undoMerge(operation: UndoOperation): Promise<void> {
    // Restore all merged items to their original state
    for (const entityState of operation.previousState) {
      if (entityState.entityType === 'item') {
        const data = entityState.data as Record<string, unknown>;

        await this.db
          .update(items)
          .set({
            name: data.name as string,
            description: (data.description as string) || null,
            category: (data.category as string) || null,
            state: (data.state as ItemState) || ItemState.ACTIVE,
            currentBuildingId: (data.currentBuildingId as string) || null,
            currentLocationId: (data.currentLocationId as string) || null,
            currentContainerId: (data.currentContainerId as string) || null,
            updatedAt: new Date(),
          })
          .where(eq(items.id, entityState.entityId));
      }
    }
  }

  /**
   * Undo a bulk update operation - restore all items to previous state
   */
  private async undoBulkUpdate(operation: UndoOperation): Promise<void> {
    for (const entityState of operation.previousState) {
      if (entityState.entityType === 'item') {
        const data = entityState.data as Record<string, unknown>;

        // Restore all captured fields
        await this.db
          .update(items)
          .set({
            ...data,
            updatedAt: new Date(),
          })
          .where(eq(items.id, entityState.entityId));
      }
    }
  }

  /**
   * Undo a bulk move operation - restore all items to previous locations
   */
  private async undoBulkMove(operation: UndoOperation, actorId?: string): Promise<void> {
    for (const entityState of operation.previousState) {
      if (entityState.entityType === 'item') {
        const data = entityState.data as {
          currentBuildingId?: string;
          currentLocationId?: string;
          currentContainerId?: string;
        };

        // Record history event for each item
        await this.historyService.recordMoved({
          itemId: entityState.entityId,
          actorId,
          toBuildingId: data.currentBuildingId || undefined,
          toLocationId: data.currentLocationId || undefined,
          toContainerId: data.currentContainerId || undefined,
          notes: 'Undone by user (bulk move)',
        });

        await this.db
          .update(items)
          .set({
            currentBuildingId: data.currentBuildingId || null,
            currentLocationId: data.currentLocationId || null,
            currentContainerId: data.currentContainerId || null,
            updatedAt: new Date(),
          })
          .where(eq(items.id, entityState.entityId));
      }
    }
  }

  /**
   * Undo a bulk delete operation - restore all items
   */
  private async undoBulkDelete(operation: UndoOperation): Promise<void> {
    for (const entityState of operation.previousState) {
      if (entityState.entityType === 'item') {
        const data = entityState.data as Record<string, unknown>;

        await this.db
          .update(items)
          .set({
            state: (data.state as ItemState) || ItemState.ACTIVE,
            currentBuildingId: (data.currentBuildingId as string) || null,
            currentLocationId: (data.currentLocationId as string) || null,
            currentContainerId: (data.currentContainerId as string) || null,
            disposedAt: null,
            disposalMethod: null,
            disposalNotes: null,
            updatedAt: new Date(),
          })
          .where(eq(items.id, entityState.entityId));
      }
    }
  }

  // ========================================
  // Helper methods for logging operations
  // ========================================

  /**
   * Log a move operation with current item state
   */
  async logMoveOperation(params: {
    userId: string;
    actorId?: string;
    itemId: string;
    currentState: {
      currentBuildingId?: string | null;
      currentLocationId?: string | null;
      currentContainerId?: string | null;
    };
    description?: string;
  }): Promise<UndoOperation> {
    return this.logOperation({
      userId: params.userId,
      actorId: params.actorId,
      operationType: UndoOperationType.MOVE,
      primaryEntityType: 'item',
      primaryEntityId: params.itemId,
      previousState: [
        {
          entityType: 'item',
          entityId: params.itemId,
          data: {
            currentBuildingId: params.currentState.currentBuildingId,
            currentLocationId: params.currentState.currentLocationId,
            currentContainerId: params.currentState.currentContainerId,
          },
        },
      ],
      description: params.description || 'Item moved',
    });
  }

  /**
   * Log a container move operation
   */
  async logContainerMoveOperation(params: {
    userId: string;
    actorId?: string;
    containerId: string;
    currentState: {
      currentBuildingId?: string | null;
      currentLocationId?: string | null;
    };
    description?: string;
  }): Promise<UndoOperation> {
    return this.logOperation({
      userId: params.userId,
      actorId: params.actorId,
      operationType: UndoOperationType.MOVE,
      primaryEntityType: 'container',
      primaryEntityId: params.containerId,
      previousState: [
        {
          entityType: 'container',
          entityId: params.containerId,
          data: {
            currentBuildingId: params.currentState.currentBuildingId,
            currentLocationId: params.currentState.currentLocationId,
          },
        },
      ],
      description: params.description || 'Container moved',
    });
  }

  /**
   * Log an unpack operation with container and all items state
   */
  async logUnpackOperation(params: {
    userId: string;
    actorId?: string;
    containerId: string;
    containerState: {
      isSealed?: boolean;
      isPacked?: boolean;
    };
    itemsState: Array<{
      itemId: string;
      currentBuildingId?: string | null;
      currentLocationId?: string | null;
      currentContainerId?: string | null;
      state?: string;
    }>;
    description?: string;
  }): Promise<UndoOperation> {
    const cascadeState: EntityState[] = params.itemsState.map((item) => ({
      entityType: 'item',
      entityId: item.itemId,
      data: {
        currentBuildingId: item.currentBuildingId,
        currentLocationId: item.currentLocationId,
        currentContainerId: item.currentContainerId,
        state: item.state,
      },
    }));

    return this.logOperation({
      userId: params.userId,
      actorId: params.actorId,
      operationType: UndoOperationType.UNPACK,
      primaryEntityType: 'container',
      primaryEntityId: params.containerId,
      previousState: [
        {
          entityType: 'container',
          entityId: params.containerId,
          data: {
            isSealed: params.containerState.isSealed,
            isPacked: params.containerState.isPacked,
          },
        },
      ],
      cascadeState,
      metadata: {
        affectedEntityCount: params.itemsState.length,
      },
      description: params.description || `Container unpacked (${params.itemsState.length} items)`,
    });
  }

  /**
   * Log a delete operation with full item state
   */
  async logDeleteOperation(params: {
    userId: string;
    actorId?: string;
    entityType: 'item' | 'container';
    entityId: string;
    currentState: Record<string, unknown>;
    description?: string;
  }): Promise<UndoOperation> {
    return this.logOperation({
      userId: params.userId,
      actorId: params.actorId,
      operationType: UndoOperationType.DELETE,
      primaryEntityType: params.entityType,
      primaryEntityId: params.entityId,
      previousState: [
        {
          entityType: params.entityType,
          entityId: params.entityId,
          data: params.currentState,
        },
      ],
      description: params.description || `${params.entityType} deleted`,
    });
  }

  /**
   * Log a bulk move operation
   */
  async logBulkMoveOperation(params: {
    userId: string;
    actorId?: string;
    items: Array<{
      itemId: string;
      currentBuildingId?: string | null;
      currentLocationId?: string | null;
      currentContainerId?: string | null;
    }>;
    description?: string;
  }): Promise<UndoOperation> {
    const previousState: EntityState[] = params.items.map((item) => ({
      entityType: 'item',
      entityId: item.itemId,
      data: {
        currentBuildingId: item.currentBuildingId,
        currentLocationId: item.currentLocationId,
        currentContainerId: item.currentContainerId,
      },
    }));

    return this.logOperation({
      userId: params.userId,
      actorId: params.actorId,
      operationType: UndoOperationType.BULK_MOVE,
      primaryEntityType: 'item',
      primaryEntityId: params.items[0]?.itemId || '',
      previousState,
      metadata: {
        affectedEntityCount: params.items.length,
      },
      description: params.description || `${params.items.length} items moved`,
    });
  }

  /**
   * Log a bulk delete operation
   */
  async logBulkDeleteOperation(params: {
    userId: string;
    actorId?: string;
    items: Array<{
      itemId: string;
      state: string;
      currentBuildingId?: string | null;
      currentLocationId?: string | null;
      currentContainerId?: string | null;
    }>;
    description?: string;
  }): Promise<UndoOperation> {
    const previousState: EntityState[] = params.items.map((item) => ({
      entityType: 'item',
      entityId: item.itemId,
      data: {
        state: item.state,
        currentBuildingId: item.currentBuildingId,
        currentLocationId: item.currentLocationId,
        currentContainerId: item.currentContainerId,
      },
    }));

    return this.logOperation({
      userId: params.userId,
      actorId: params.actorId,
      operationType: UndoOperationType.BULK_DELETE,
      primaryEntityType: 'item',
      primaryEntityId: params.items[0]?.itemId || '',
      previousState,
      metadata: {
        affectedEntityCount: params.items.length,
      },
      description: params.description || `${params.items.length} items deleted`,
    });
  }

  // ========================================
  // Expiration and pruning
  // ========================================

  /**
   * Delete expired operations (older than 24 hours)
   * Should be called daily via cron job or on-demand
   */
  async pruneExpiredOperations(): Promise<number> {
    const now = new Date();

    const result = await this.db
      .delete(undoOperations)
      .where(lt(undoOperations.expiresAt, now))
      .returning({ id: undoOperations.id });

    return result.length;
  }

  /**
   * Get count of expired operations (for monitoring)
   */
  async getExpiredOperationCount(): Promise<number> {
    const now = new Date();
    const result = await this.db
      .select({ id: undoOperations.id })
      .from(undoOperations)
      .where(lt(undoOperations.expiresAt, now));

    return result.length;
  }

  /**
   * Get operations for a specific entity
   */
  async getOperationsForEntity(entityType: string, entityId: string): Promise<UndoOperation[]> {
    return this.db
      .select()
      .from(undoOperations)
      .where(
        and(
          eq(undoOperations.primaryEntityType, entityType),
          eq(undoOperations.primaryEntityId, entityId)
        )
      )
      .orderBy(desc(undoOperations.createdAt));
  }

  /**
   * Cancel a pending operation (mark as undone without executing)
   */
  async cancelOperation(operationId: string): Promise<boolean> {
    const result = await this.db
      .update(undoOperations)
      .set({
        undone: true,
        undoneAt: new Date(),
      })
      .where(eq(undoOperations.id, operationId))
      .returning({ id: undoOperations.id });

    return result.length > 0;
  }
}

import { eq, inArray } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { items } from '@/db/schema/items';
import { areas } from '@/db/schema/areas';
import { HistoryService } from '@/services/history';
import { UndoService } from '@/services/undo';
import { UndoOperationType, EntityState } from '@/db/schema/undo-operations';
import { logError, logWarning } from '@/lib/error-logger';

/**
 * Fields that can be bulk updated
 */
export type BulkEditableField = 'category' | 'currentAreaId' | 'tags';

/**
 * Changes to apply in a bulk update
 */
export interface BulkUpdateChanges {
  category?: string;
  currentAreaId?: string;
  tags?: string[];
}

/**
 * Result of updating a single item
 */
export interface ItemUpdateResult {
  itemId: string;
  success: boolean;
  error?: string;
}

/**
 * Result of a bulk update operation
 */
export interface BulkUpdateResult {
  successCount: number;
  failureCount: number;
  results: ItemUpdateResult[];
  undoOperationId?: string;
}

/**
 * Item state captured before update (for undo)
 */
interface CapturedItemState {
  itemId: string;
  category: string | null;
  currentAreaId: string | null;
  currentLocationId: string | null;
  aiExtractedData: Record<string, unknown> | null;
}

/**
 * BulkEditService
 *
 * Enables efficient bulk updates to multiple items at once.
 * Supports location, category, and tag changes while maintaining audit trail.
 *
 * Key features:
 * - Validates all items belong to user before update
 * - Logs individual history events per item modified
 * - Returns success/failure counts with details
 * - Supports undo for entire bulk operation (24-hour window)
 */
export class BulkEditService {
  private historyService: HistoryService;
  private undoService: UndoService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
    this.undoService = new UndoService(db);
  }

  /**
   * Bulk update multiple items with the same field changes
   *
   * @param itemIds - Array of item IDs to update
   * @param changes - Field changes to apply (category, location, tags)
   * @param userId - User performing the update (for ownership validation)
   * @param actorId - Actor ID for history tracking
   * @returns BulkUpdateResult with success/failure counts and undo operation ID
   */
  async bulkUpdate(
    itemIds: string[],
    changes: BulkUpdateChanges,
    userId: string,
    actorId?: string
  ): Promise<BulkUpdateResult> {
    const results: ItemUpdateResult[] = [];
    let successCount = 0;
    let failureCount = 0;

    // Validate input
    if (!itemIds || itemIds.length === 0) {
      return { successCount: 0, failureCount: 0, results: [] };
    }

    if (!changes || Object.keys(changes).length === 0) {
      return {
        successCount: 0,
        failureCount: itemIds.length,
        results: itemIds.map((itemId) => ({
          itemId,
          success: false,
          error: 'No changes specified',
        })),
      };
    }

    // Validate area exists if changing area
    let targetLocationId: string | null = null;
    if (changes.currentAreaId) {
      const [area] = await this.db
        .select({ locationId: areas.locationId })
        .from(areas)
        .where(eq(areas.id, changes.currentAreaId))
        .limit(1);

      if (!area) {
        return {
          successCount: 0,
          failureCount: itemIds.length,
          results: itemIds.map((itemId) => ({
            itemId,
            success: false,
            error: 'Invalid area ID',
          })),
        };
      }
      targetLocationId = area.locationId;
    }

    // Fetch all items to validate ownership and capture previous state
    const existingItems = await this.db
      .select({
        id: items.id,
        userId: items.userId,
        category: items.category,
        currentAreaId: items.currentAreaId,
        currentLocationId: items.currentLocationId,
        aiExtractedData: items.aiExtractedData,
      })
      .from(items)
      .where(inArray(items.id, itemIds));

    // Build map for quick lookup
    const itemMap = new Map(existingItems.map((item) => [item.id, item]));

    // Capture previous state for items we'll actually update
    const capturedStates: CapturedItemState[] = [];
    const validItemIds: string[] = [];

    // First pass: validate all items
    for (const itemId of itemIds) {
      const item = itemMap.get(itemId);

      if (!item) {
        results.push({ itemId, success: false, error: 'Item not found' });
        failureCount++;
        continue;
      }

      if (item.userId !== userId) {
        results.push({ itemId, success: false, error: 'Item not owned by user' });
        failureCount++;
        continue;
      }

      // Capture state for undo
      capturedStates.push({
        itemId: item.id,
        category: item.category,
        currentAreaId: item.currentAreaId,
        currentLocationId: item.currentLocationId,
        aiExtractedData: item.aiExtractedData as Record<string, unknown> | null,
      });
      validItemIds.push(itemId);
    }

    // If no valid items, return early
    if (validItemIds.length === 0) {
      return { successCount, failureCount, results };
    }

    // Log undo operation before making changes
    let undoOperationId: string | undefined;
    try {
      const undoOperation = await this.logBulkUpdateOperation({
        userId,
        actorId,
        items: capturedStates,
        changes,
        description: this.buildDescription(changes, validItemIds.length),
      });
      undoOperationId = undoOperation.id;
    } catch (error) {
      logWarning('Failed to log undo operation for bulk update', {
        componentName: 'BulkEditService',
        userAction: 'bulkUpdate',
        metadata: { error, itemCount: validItemIds.length },
      });
    }

    // Second pass: update items and log history
    for (const itemId of validItemIds) {
      try {
        const previousState = capturedStates.find((s) => s.itemId === itemId)!;
        await this.updateSingleItem(itemId, changes, targetLocationId, previousState, actorId);
        results.push({ itemId, success: true });
        successCount++;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        logError(error instanceof Error ? error : new Error(errorMessage), {
          componentName: 'BulkEditService',
          userAction: 'bulkUpdate',
          metadata: { itemId },
        });
        results.push({ itemId, success: false, error: errorMessage });
        failureCount++;
      }
    }

    return { successCount, failureCount, results, undoOperationId };
  }

  /**
   * Update a single item and log history event
   */
  private async updateSingleItem(
    itemId: string,
    changes: BulkUpdateChanges,
    targetLocationId: string | null,
    previousState: CapturedItemState,
    actorId?: string
  ): Promise<void> {
    // Build update object
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (changes.category !== undefined) {
      updateData.category = changes.category;
    }

    if (changes.currentAreaId !== undefined) {
      updateData.currentAreaId = changes.currentAreaId;
      updateData.currentLocationId = targetLocationId;
      // Clear container when moving to a new area
      updateData.currentContainerId = null;
    }

    if (changes.tags !== undefined) {
      // Store tags in aiExtractedData.tags
      const existingData = previousState.aiExtractedData || {};
      updateData.aiExtractedData = {
        ...existingData,
        tags: changes.tags,
      };
    }

    // Perform update
    await this.db.update(items).set(updateData).where(eq(items.id, itemId));

    // Log history event
    await this.historyService.recordEvent({
      itemId,
      eventType: 'updated',
      actorId,
      actorType: 'user',
      fromLocationId: previousState.currentLocationId || undefined,
      fromAreaId: previousState.currentAreaId || undefined,
      toLocationId: targetLocationId || previousState.currentLocationId || undefined,
      toAreaId: changes.currentAreaId || previousState.currentAreaId || undefined,
      metadata: {
        bulkUpdate: true,
        changes: this.getChangesSummary(changes, previousState),
      },
      notes: 'Bulk update',
    });
  }

  /**
   * Log a bulk update operation for undo support
   */
  private async logBulkUpdateOperation(params: {
    userId: string;
    actorId?: string;
    items: CapturedItemState[];
    changes: BulkUpdateChanges;
    description?: string;
  }) {
    const previousState: EntityState[] = params.items.map((item) => ({
      entityType: 'item',
      entityId: item.itemId,
      data: {
        category: item.category,
        currentAreaId: item.currentAreaId,
        currentLocationId: item.currentLocationId,
        aiExtractedData: item.aiExtractedData,
      },
    }));

    return this.undoService.logOperation({
      userId: params.userId,
      actorId: params.actorId,
      operationType: UndoOperationType.BULK_UPDATE,
      primaryEntityType: 'item',
      primaryEntityId: params.items[0]?.itemId || '',
      previousState,
      metadata: {
        affectedEntityCount: params.items.length,
      },
      description: params.description,
    });
  }

  /**
   * Build a human-readable description of the bulk update
   */
  private buildDescription(changes: BulkUpdateChanges, itemCount: number): string {
    const changeDescriptions: string[] = [];

    if (changes.category !== undefined) {
      changeDescriptions.push(`category to "${changes.category}"`);
    }
    if (changes.currentAreaId !== undefined) {
      changeDescriptions.push('area');
    }
    if (changes.tags !== undefined) {
      changeDescriptions.push(`tags to [${changes.tags.join(', ')}]`);
    }

    const changesText = changeDescriptions.join(', ');
    return `Bulk update ${itemCount} item${itemCount === 1 ? '' : 's'}: ${changesText}`;
  }

  /**
   * Get a summary of changes for history metadata
   */
  private getChangesSummary(
    changes: BulkUpdateChanges,
    previousState: CapturedItemState
  ): Record<string, { from: unknown; to: unknown }> {
    const summary: Record<string, { from: unknown; to: unknown }> = {};

    if (changes.category !== undefined) {
      summary.category = { from: previousState.category, to: changes.category };
    }
    if (changes.currentAreaId !== undefined) {
      summary.currentAreaId = {
        from: previousState.currentAreaId,
        to: changes.currentAreaId,
      };
    }
    if (changes.tags !== undefined) {
      const existingTags = (previousState.aiExtractedData as { tags?: string[] })?.tags || [];
      summary.tags = { from: existingTags, to: changes.tags };
    }

    return summary;
  }
}

import { Database } from '@/db/client';
import { items, ItemState, areas } from '@/db/schema';
import { eq, and, or, isNull, desc, inArray } from 'drizzle-orm';
import { HistoryService } from '@/services/history';

/**
 * Item with unknown area details for reconciliation
 */
export interface UnknownAreaItem {
  id: string;
  name: string;
  category: string | null;
  images: string[] | null;
  state: ItemState;
  value: string | null;
  createdAt: Date;
  currentLocationId: string | null;
  currentAreaId: string | null;
}

/**
 * Result of reconciliation operation
 */
export interface ReconciliationResult {
  itemId: string;
  success: boolean;
  newAreaId?: string;
  newLocationId?: string;
  error?: string;
}

/**
 * Progress stats for reconciliation session
 */
export interface ReconciliationProgress {
  totalUnknown: number;
  reconciled: number;
  remaining: number;
}

/**
 * Reconciliation Service
 * Handles querying and updating items with unknown/null areas
 * Core feature: Help users clean up items that don't have a known area
 */
export class ReconciliationService {
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  /**
   * Get items with unknown or null area for reconciliation
   * Returns items where:
   * - state is UNKNOWN, OR
   * - currentAreaId is null (and state is not terminal)
   */
  async getItemsWithUnknownArea(
    userId: string,
    options?: {
      limit?: number;
      offset?: number;
    }
  ): Promise<UnknownAreaItem[]> {
    const limit = options?.limit ?? 50;
    const offset = options?.offset ?? 0;

    const unknownItems = await this.db
      .select({
        id: items.id,
        name: items.name,
        category: items.category,
        images: items.images,
        state: items.state,
        value: items.value,
        createdAt: items.createdAt,
        currentLocationId: items.currentLocationId,
        currentAreaId: items.currentAreaId,
      })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          or(
            // Items explicitly marked as UNKNOWN state
            eq(items.state, 'UNKNOWN'),
            // Items with null area that aren't in terminal states
            and(
              isNull(items.currentAreaId),
              // SQL: state NOT IN ('SOLD', 'DONATED', 'DISPOSED')
              // Use a condition that excludes terminal states
              or(
                eq(items.state, 'ACTIVE'),
                eq(items.state, 'PACKED'),
                eq(items.state, 'IN_TRANSIT'),
                eq(items.state, 'STORED'),
                eq(items.state, 'LOANED'),
                eq(items.state, 'LISTED'),
                eq(items.state, 'UNKNOWN')
              )
            )
          )
        )
      )
      .orderBy(desc(items.createdAt))
      .limit(limit)
      .offset(offset);

    return unknownItems.map((item) => ({
      ...item,
      images: item.images as string[] | null,
      state: item.state as ItemState,
      value: item.value?.toString() ?? null,
    }));
  }

  /**
   * Get total count of items needing reconciliation
   */
  async getUnknownAreaCount(userId: string): Promise<number> {
    const unknownItems = await this.db
      .select({ id: items.id })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          or(
            eq(items.state, 'UNKNOWN'),
            and(
              isNull(items.currentAreaId),
              or(
                eq(items.state, 'ACTIVE'),
                eq(items.state, 'PACKED'),
                eq(items.state, 'IN_TRANSIT'),
                eq(items.state, 'STORED'),
                eq(items.state, 'LOANED'),
                eq(items.state, 'LISTED'),
                eq(items.state, 'UNKNOWN')
              )
            )
          )
        )
      );

    return unknownItems.length;
  }

  /**
   * Get reconciliation progress for a user
   */
  async getProgress(userId: string): Promise<ReconciliationProgress> {
    const totalUnknown = await this.getUnknownAreaCount(userId);

    return {
      totalUnknown,
      reconciled: 0, // This would be tracked in session state on client
      remaining: totalUnknown,
    };
  }

  /**
   * Assign an area to a single item during reconciliation
   * Updates area and logs history event
   */
  async assignArea(params: {
    itemId: string;
    userId: string;
    locationId: string;
    areaId: string;
    actorId: string;
    notes?: string;
  }): Promise<ReconciliationResult> {
    // Verify item exists and belongs to user
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, params.itemId), eq(items.userId, params.userId)),
    });

    if (!item) {
      return {
        itemId: params.itemId,
        success: false,
        error: 'Item not found',
      };
    }

    // Verify area exists and belongs to user via location
    const area = await this.db.query.areas.findFirst({
      where: eq(areas.id, params.areaId),
      with: { location: true },
    });

    if (!area || area.location?.userId !== params.userId) {
      return {
        itemId: params.itemId,
        success: false,
        error: 'Area not found or not owned by user',
      };
    }

    // Determine new state - if was UNKNOWN, set to ACTIVE
    const newState: ItemState = item.state === 'UNKNOWN' ? 'ACTIVE' : item.state;

    // Record history event for the move
    await this.historyService.recordMoved({
      itemId: params.itemId,
      actorId: params.actorId,
      fromLocationId: item.currentLocationId ?? undefined,
      fromAreaId: item.currentAreaId ?? undefined,
      toLocationId: params.locationId,
      toAreaId: params.areaId,
      notes: params.notes ?? 'Area assigned during reconciliation',
    });

    // Update item
    await this.db
      .update(items)
      .set({
        currentLocationId: params.locationId,
        currentAreaId: params.areaId,
        currentContainerId: null, // Clear container when assigning to area
        state: newState,
        lastVerifiedAt: new Date(),
        needsReview: false,
        updatedAt: new Date(),
      })
      .where(eq(items.id, params.itemId));

    return {
      itemId: params.itemId,
      success: true,
      newAreaId: params.areaId,
      newLocationId: params.locationId,
    };
  }

  /**
   * Bulk assign area to multiple items
   * More efficient than calling assignArea repeatedly
   */
  async bulkAssignArea(params: {
    itemIds: string[];
    userId: string;
    locationId: string;
    areaId: string;
    actorId: string;
    notes?: string;
  }): Promise<{ success: number; failed: number; results: ReconciliationResult[] }> {
    if (params.itemIds.length === 0) {
      return { success: 0, failed: 0, results: [] };
    }

    // Verify all items belong to user
    const userItems = await this.db.query.items.findMany({
      where: and(eq(items.userId, params.userId), inArray(items.id, params.itemIds)),
    });

    if (userItems.length !== params.itemIds.length) {
      return {
        success: 0,
        failed: params.itemIds.length,
        results: params.itemIds.map((id) => ({
          itemId: id,
          success: false,
          error: 'One or more items not found or not owned by user',
        })),
      };
    }

    // Verify area ownership
    const area = await this.db.query.areas.findFirst({
      where: eq(areas.id, params.areaId),
      with: { location: true },
    });

    if (!area || area.location?.userId !== params.userId) {
      return {
        success: 0,
        failed: params.itemIds.length,
        results: params.itemIds.map((id) => ({
          itemId: id,
          success: false,
          error: 'Area not found or not owned by user',
        })),
      };
    }

    // Record history events for all items
    await Promise.all(
      userItems.map((item) =>
        this.historyService.recordMoved({
          itemId: item.id,
          actorId: params.actorId,
          fromLocationId: item.currentLocationId ?? undefined,
          fromAreaId: item.currentAreaId ?? undefined,
          toLocationId: params.locationId,
          toAreaId: params.areaId,
          notes: params.notes ?? 'Area assigned during bulk reconciliation',
        })
      )
    );

    // Bulk update all items
    await this.db
      .update(items)
      .set({
        currentLocationId: params.locationId,
        currentAreaId: params.areaId,
        currentContainerId: null,
        state: 'ACTIVE', // Reset state to ACTIVE for all reconciled items
        lastVerifiedAt: new Date(),
        needsReview: false,
        updatedAt: new Date(),
      })
      .where(and(eq(items.userId, params.userId), inArray(items.id, params.itemIds)));

    return {
      success: params.itemIds.length,
      failed: 0,
      results: params.itemIds.map((id) => ({
        itemId: id,
        success: true,
        newAreaId: params.areaId,
        newLocationId: params.locationId,
      })),
    };
  }

  /**
   * Skip an item during reconciliation (mark as explicitly UNKNOWN)
   * Item remains in the queue but user indicated they don't know where it is
   */
  async skipItem(params: {
    itemId: string;
    userId: string;
    actorId: string;
    notes?: string;
  }): Promise<ReconciliationResult> {
    // Verify item exists and belongs to user
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, params.itemId), eq(items.userId, params.userId)),
    });

    if (!item) {
      return {
        itemId: params.itemId,
        success: false,
        error: 'Item not found',
      };
    }

    // Update state to UNKNOWN if not already
    if (item.state !== 'UNKNOWN') {
      await this.db
        .update(items)
        .set({
          state: 'UNKNOWN',
          needsReview: true,
          updatedAt: new Date(),
        })
        .where(eq(items.id, params.itemId));
    }

    return {
      itemId: params.itemId,
      success: true,
    };
  }
}

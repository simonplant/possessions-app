import { Database } from '@/db/client';
import { items, ItemState, locations } from '@/db/schema';
import { eq, and, or, isNull, desc, inArray } from 'drizzle-orm';
import { HistoryService } from '@/services/history';

/**
 * Item with unknown location details for reconciliation
 */
export interface UnknownLocationItem {
  id: string;
  name: string;
  category: string | null;
  images: string[] | null;
  state: ItemState;
  value: string | null;
  createdAt: Date;
  currentBuildingId: string | null;
  currentLocationId: string | null;
}

/**
 * Result of reconciliation operation
 */
export interface ReconciliationResult {
  itemId: string;
  success: boolean;
  newLocationId?: string;
  newBuildingId?: string;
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
 * Handles querying and updating items with unknown/null locations
 * Core feature: Help users clean up items that don't have a known location
 */
export class ReconciliationService {
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  /**
   * Get items with unknown or null location for reconciliation
   * Returns items where:
   * - state is UNKNOWN, OR
   * - currentLocationId is null (and state is not terminal)
   */
  async getItemsWithUnknownLocation(
    userId: string,
    options?: {
      limit?: number;
      offset?: number;
    }
  ): Promise<UnknownLocationItem[]> {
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
        currentBuildingId: items.currentBuildingId,
        currentLocationId: items.currentLocationId,
      })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          or(
            // Items explicitly marked as UNKNOWN state
            eq(items.state, 'UNKNOWN'),
            // Items with null location that aren't in terminal states
            and(
              isNull(items.currentLocationId),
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
  async getUnknownLocationCount(userId: string): Promise<number> {
    const unknownItems = await this.db
      .select({ id: items.id })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          or(
            eq(items.state, 'UNKNOWN'),
            and(
              isNull(items.currentLocationId),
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
    const totalUnknown = await this.getUnknownLocationCount(userId);

    return {
      totalUnknown,
      reconciled: 0, // This would be tracked in session state on client
      remaining: totalUnknown,
    };
  }

  /**
   * Assign a location to a single item during reconciliation
   * Updates location and logs history event
   */
  async assignLocation(params: {
    itemId: string;
    userId: string;
    buildingId: string;
    locationId: string;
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

    // Verify location exists and belongs to user via building
    const location = await this.db.query.locations.findFirst({
      where: eq(locations.id, params.locationId),
      with: { building: true },
    });

    if (!location || location.building?.userId !== params.userId) {
      return {
        itemId: params.itemId,
        success: false,
        error: 'Location not found or not owned by user',
      };
    }

    // Determine new state - if was UNKNOWN, set to ACTIVE
    const newState: ItemState = item.state === 'UNKNOWN' ? 'ACTIVE' : item.state;

    // Record history event for the move
    await this.historyService.recordMoved({
      itemId: params.itemId,
      actorId: params.actorId,
      fromBuildingId: item.currentBuildingId ?? undefined,
      fromLocationId: item.currentLocationId ?? undefined,
      toBuildingId: params.buildingId,
      toLocationId: params.locationId,
      notes: params.notes ?? 'Location assigned during reconciliation',
    });

    // Update item
    await this.db
      .update(items)
      .set({
        currentBuildingId: params.buildingId,
        currentLocationId: params.locationId,
        currentContainerId: null, // Clear container when assigning to location
        state: newState,
        lastVerifiedAt: new Date(),
        needsReview: false,
        updatedAt: new Date(),
      })
      .where(eq(items.id, params.itemId));

    return {
      itemId: params.itemId,
      success: true,
      newLocationId: params.locationId,
      newBuildingId: params.buildingId,
    };
  }

  /**
   * Bulk assign location to multiple items
   * More efficient than calling assignLocation repeatedly
   */
  async bulkAssignLocation(params: {
    itemIds: string[];
    userId: string;
    buildingId: string;
    locationId: string;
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

    // Verify location ownership
    const location = await this.db.query.locations.findFirst({
      where: eq(locations.id, params.locationId),
      with: { building: true },
    });

    if (!location || location.building?.userId !== params.userId) {
      return {
        success: 0,
        failed: params.itemIds.length,
        results: params.itemIds.map((id) => ({
          itemId: id,
          success: false,
          error: 'Location not found or not owned by user',
        })),
      };
    }

    // Record history events for all items
    await Promise.all(
      userItems.map((item) =>
        this.historyService.recordMoved({
          itemId: item.id,
          actorId: params.actorId,
          fromBuildingId: item.currentBuildingId ?? undefined,
          fromLocationId: item.currentLocationId ?? undefined,
          toBuildingId: params.buildingId,
          toLocationId: params.locationId,
          notes: params.notes ?? 'Location assigned during bulk reconciliation',
        })
      )
    );

    // Bulk update all items
    await this.db
      .update(items)
      .set({
        currentBuildingId: params.buildingId,
        currentLocationId: params.locationId,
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
        newLocationId: params.locationId,
        newBuildingId: params.buildingId,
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

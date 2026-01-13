import { eq, and } from 'drizzle-orm';
import { Database } from '@/db/client';
import { items, ItemCondition, ConditionPhoto, Item } from '@/db/schema/items';
import { ItemEventType, ItemHistory } from '@/db/schema/item-history';
import { HistoryService } from '@/services/history';

/**
 * ConditionService
 *
 * Manages item condition tracking over time with before/after photos.
 * PRD Requirement: Track condition degradation for insurance and resale value estimates.
 *
 * C4-001 Feature:
 * - Condition field: new, excellent, good, fair, poor
 * - Timestamped photos for condition evidence
 * - Condition history timeline
 * - Impact on insurance/resale value estimates
 */
export class ConditionService {
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  /**
   * Update an item's condition with optional photo evidence
   */
  async updateCondition(params: {
    itemId: string;
    condition: ItemCondition;
    photoUrl?: string;
    notes?: string;
    actorId?: string;
  }): Promise<{
    item: Item;
    historyEvent: ItemHistory;
  }> {
    // Get the current item to capture previous condition
    const [currentItem] = await this.db
      .select()
      .from(items)
      .where(eq(items.id, params.itemId));

    if (!currentItem) {
      throw new Error(`Item not found: ${params.itemId}`);
    }

    const previousCondition = currentItem.condition;
    const existingPhotos = currentItem.conditionPhotos || [];

    // Build new condition photo if provided
    const newConditionPhotos: ConditionPhoto[] = [...existingPhotos];
    if (params.photoUrl) {
      newConditionPhotos.push({
        url: params.photoUrl,
        takenAt: new Date().toISOString(),
        condition: params.condition,
        notes: params.notes,
      });
    }

    // Update the item
    const [updatedItem] = await this.db
      .update(items)
      .set({
        condition: params.condition,
        conditionPhotos: newConditionPhotos,
        updatedAt: new Date(),
      })
      .where(eq(items.id, params.itemId))
      .returning();

    // Record the history event
    const historyEvent = await this.historyService.recordConditionUpdated({
      itemId: params.itemId,
      actorId: params.actorId,
      previousCondition: previousCondition || undefined,
      newCondition: params.condition,
      evidencePhotoUrl: params.photoUrl,
      notes: params.notes,
    });

    return { item: updatedItem, historyEvent };
  }

  /**
   * Get the condition history timeline for an item
   * Returns all condition_updated events in reverse chronological order
   */
  async getConditionTimeline(
    itemId: string,
    options: { limit?: number; offset?: number } = {}
  ): Promise<{
    events: ItemHistory[];
    total: number;
    hasMore: boolean;
  }> {
    const { limit = 20, offset = 0 } = options;

    // Use the history service's paginated method with condition_updated filter
    const result = await this.historyService.getItemHistoryPaginated(itemId, {
      limit,
      offset,
      eventTypes: [ItemEventType.CONDITION_UPDATED],
    });

    return {
      events: result.events,
      total: result.total,
      hasMore: result.hasMore,
    };
  }

  /**
   * Get the current condition and all condition photos for an item
   */
  async getItemCondition(itemId: string): Promise<{
    condition: ItemCondition | null;
    photos: ConditionPhoto[];
    degradationTrend: 'improving' | 'stable' | 'degrading' | 'unknown';
  }> {
    const [item] = await this.db.select().from(items).where(eq(items.id, itemId));

    if (!item) {
      throw new Error(`Item not found: ${itemId}`);
    }

    const photos = item.conditionPhotos || [];
    const degradationTrend = await this.calculateDegradationTrend(itemId);

    return {
      condition: item.condition || null,
      photos,
      degradationTrend,
    };
  }

  /**
   * Calculate the degradation trend based on condition history
   */
  async calculateDegradationTrend(
    itemId: string
  ): Promise<'improving' | 'stable' | 'degrading' | 'unknown'> {
    const conditionRanking: Record<ItemCondition, number> = {
      new: 5,
      excellent: 4,
      good: 3,
      fair: 2,
      poor: 1,
    };

    const timeline = await this.getConditionTimeline(itemId, { limit: 10 });

    if (timeline.events.length < 2) {
      return 'unknown';
    }

    // Get the oldest and newest conditions from history
    const newest = timeline.events[0];
    const oldest = timeline.events[timeline.events.length - 1];

    const newestCondition = newest.newState as ItemCondition | null;
    const oldestCondition = oldest.newState as ItemCondition | null;

    if (!newestCondition || !oldestCondition) {
      return 'unknown';
    }

    const newestRank = conditionRanking[newestCondition] ?? 0;
    const oldestRank = conditionRanking[oldestCondition] ?? 0;

    if (newestRank > oldestRank) {
      return 'improving';
    } else if (newestRank < oldestRank) {
      return 'degrading';
    }
    return 'stable';
  }

  /**
   * Get condition value impact multiplier for insurance/resale estimates
   * Returns a multiplier to apply to base value (e.g., 0.9 for good condition)
   */
  getConditionValueMultiplier(condition: ItemCondition | null): number {
    const multipliers: Record<ItemCondition, number> = {
      new: 1.0,
      excellent: 0.95,
      good: 0.85,
      fair: 0.65,
      poor: 0.35,
    };

    if (!condition) {
      return 0.85; // Default to 'good' assumption if no condition set
    }

    return multipliers[condition] ?? 0.85;
  }

  /**
   * Calculate estimated resale value based on condition
   */
  async getEstimatedResaleValue(itemId: string): Promise<{
    baseValue: number;
    conditionMultiplier: number;
    estimatedValue: number;
    condition: ItemCondition | null;
  }> {
    const [item] = await this.db.select().from(items).where(eq(items.id, itemId));

    if (!item) {
      throw new Error(`Item not found: ${itemId}`);
    }

    const baseValue = parseFloat(
      item.currentValue?.toString() || item.value?.toString() || '0'
    );
    const conditionMultiplier = this.getConditionValueMultiplier(item.condition);
    const estimatedValue = Math.round(baseValue * conditionMultiplier * 100) / 100;

    return {
      baseValue,
      conditionMultiplier,
      estimatedValue,
      condition: item.condition || null,
    };
  }

  /**
   * Add a condition photo without changing the condition
   * Useful for documenting current state
   */
  async addConditionPhoto(params: {
    itemId: string;
    photoUrl: string;
    notes?: string;
    actorId?: string;
  }): Promise<typeof items.$inferSelect> {
    const [item] = await this.db.select().from(items).where(eq(items.id, params.itemId));

    if (!item) {
      throw new Error(`Item not found: ${params.itemId}`);
    }

    const existingPhotos = item.conditionPhotos || [];
    const currentCondition = item.condition || 'good'; // Default to good if not set

    const newPhoto: ConditionPhoto = {
      url: params.photoUrl,
      takenAt: new Date().toISOString(),
      condition: currentCondition as ItemCondition,
      notes: params.notes,
    };

    const [updatedItem] = await this.db
      .update(items)
      .set({
        conditionPhotos: [...existingPhotos, newPhoto],
        updatedAt: new Date(),
      })
      .where(eq(items.id, params.itemId))
      .returning();

    return updatedItem;
  }

  /**
   * Get items with poor or fair condition that may need attention
   */
  async getItemsNeedingAttention(
    userId: string,
    options: { limit?: number; offset?: number } = {}
  ): Promise<{
    items: Array<typeof items.$inferSelect>;
    total: number;
  }> {
    const { limit = 20, offset = 0 } = options;

    const poorConditionItems = await this.db
      .select()
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          eq(items.condition, 'poor')
        )
      )
      .limit(limit)
      .offset(offset);

    const fairConditionItems = await this.db
      .select()
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          eq(items.condition, 'fair')
        )
      )
      .limit(limit)
      .offset(offset);

    const allItems = [...poorConditionItems, ...fairConditionItems];

    return {
      items: allItems.slice(0, limit),
      total: allItems.length,
    };
  }
}

import { Database } from '@/db/client';
import { items, itemHistory } from '@/db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { HistoryService } from '@/services/history';
import { logError } from '@/lib/error-logger';

/**
 * Dismissed duplicate pairs stored in localStorage on client
 * Server stores dismissals in a simple JSON array in user preferences
 */
export interface DismissedPair {
  item1Id: string;
  item2Id: string;
  dismissedAt: string;
}

/**
 * Field selection for merge - which item's value to keep
 */
export interface MergeFieldSelection {
  name: 'item1' | 'item2';
  description: 'item1' | 'item2';
  category: 'item1' | 'item2';
  value: 'item1' | 'item2';
  images: 'item1' | 'item2' | 'both';
  location: 'item1' | 'item2';
  notes: 'item1' | 'item2' | 'both';
}

/**
 * Result of a merge operation
 */
export interface MergeResult {
  survivingItemId: string;
  deletedItemId: string;
  mergedFields: string[];
  historyPreserved: boolean;
}

/**
 * Duplicate Merge Service
 *
 * Handles merging duplicate items and dismissing false positives.
 * Preserves history from both items when merging.
 */
export class DuplicateMergeService {
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  /**
   * Merge two duplicate items into one
   *
   * @param userId - Owner of the items
   * @param item1Id - First item ID (will be the surviving item by default)
   * @param item2Id - Second item ID (will be deleted after merge)
   * @param fieldSelections - Which item's values to keep for each field
   * @param actorId - User performing the merge
   * @returns Result of the merge operation
   */
  async mergeItems(
    userId: string,
    item1Id: string,
    item2Id: string,
    fieldSelections: MergeFieldSelection,
    actorId: string
  ): Promise<MergeResult> {
    // Validate both items exist and belong to user
    const [item1, item2] = await Promise.all([
      this.db.query.items.findFirst({
        where: and(eq(items.id, item1Id), eq(items.userId, userId)),
      }),
      this.db.query.items.findFirst({
        where: and(eq(items.id, item2Id), eq(items.userId, userId)),
      }),
    ]);

    if (!item1) {
      throw new Error(`Item not found: ${item1Id}`);
    }
    if (!item2) {
      throw new Error(`Item not found: ${item2Id}`);
    }

    // Determine surviving item (item1 by default)
    const survivingItem = item1;
    const deletedItem = item2;
    const mergedFields: string[] = [];

    // Build merged data based on field selections
    const mergedData: Partial<typeof items.$inferInsert> = {};

    // Name
    if (fieldSelections.name === 'item2') {
      mergedData.name = item2.name;
      mergedFields.push('name');
    }

    // Description
    if (fieldSelections.description === 'item2') {
      mergedData.description = item2.description;
      mergedFields.push('description');
    } else if (
      fieldSelections.description === 'item1' &&
      !item1.description &&
      item2.description
    ) {
      // Take item2's description if item1 has none
      mergedData.description = item2.description;
      mergedFields.push('description');
    }

    // Category
    if (fieldSelections.category === 'item2') {
      mergedData.category = item2.category;
      mergedData.subCategory = item2.subCategory;
      mergedFields.push('category');
    }

    // Value
    if (fieldSelections.value === 'item2') {
      mergedData.value = item2.value;
      mergedData.currentValue = item2.currentValue;
      mergedData.purchasePrice = item2.purchasePrice;
      mergedData.purchaseDate = item2.purchaseDate;
      mergedFields.push('value');
    }

    // Images - can combine both
    if (fieldSelections.images === 'item2') {
      mergedData.images = item2.images;
      mergedFields.push('images');
    } else if (fieldSelections.images === 'both') {
      const images1 = (item1.images as string[]) || [];
      const images2 = (item2.images as string[]) || [];
      // Deduplicate images
      const combinedImages = [...new Set([...images1, ...images2])];
      mergedData.images = combinedImages;
      mergedFields.push('images');
    }

    // Location
    if (fieldSelections.location === 'item2') {
      mergedData.currentBuildingId = item2.currentBuildingId;
      mergedData.currentLocationId = item2.currentLocationId;
      mergedData.currentContainerId = item2.currentContainerId;
      mergedFields.push('location');
    }

    // Notes - can combine both
    if (fieldSelections.notes === 'item2') {
      mergedData.notes = item2.notes;
      mergedFields.push('notes');
    } else if (fieldSelections.notes === 'both' && item1.notes && item2.notes) {
      mergedData.notes = `${item1.notes}\n\n---\n\n${item2.notes}`;
      mergedFields.push('notes');
    } else if (fieldSelections.notes === 'both' && !item1.notes && item2.notes) {
      mergedData.notes = item2.notes;
      mergedFields.push('notes');
    }

    // Update AI extracted data - merge objects
    if (item2.aiExtractedData) {
      const existingData = (item1.aiExtractedData as Record<string, unknown>) || {};
      const newData = item2.aiExtractedData as Record<string, unknown>;
      mergedData.aiExtractedData = { ...existingData, ...newData };
    }

    // Update timestamps
    mergedData.updatedAt = new Date();

    // Perform the merge in a transaction-like manner
    try {
      // 1. Update surviving item with merged data
      if (Object.keys(mergedData).length > 0) {
        await this.db
          .update(items)
          .set(mergedData)
          .where(eq(items.id, survivingItem.id));
      }

      // 2. Transfer history from deleted item to surviving item
      await this.transferHistory(deletedItem.id, survivingItem.id);

      // 3. Record merge event in history
      await this.historyService.recordEvent({
        itemId: survivingItem.id,
        eventType: 'updated',
        actorId,
        notes: `Merged with duplicate item "${deletedItem.name}" (ID: ${deletedItem.id})`,
        metadata: {
          mergeOperation: true,
          deletedItemId: deletedItem.id,
          deletedItemName: deletedItem.name,
          mergedFields,
        },
      });

      // 4. Delete the duplicate item
      await this.db.delete(items).where(eq(items.id, deletedItem.id));

      return {
        survivingItemId: survivingItem.id,
        deletedItemId: deletedItem.id,
        mergedFields,
        historyPreserved: true,
      };
    } catch (error) {
      logError(error instanceof Error ? error : new Error(String(error)), {
        componentName: 'DuplicateMergeService',
        userAction: 'mergeItems',
        metadata: { item1Id, item2Id, userId },
      });
      throw new Error('Failed to merge items');
    }
  }

  /**
   * Transfer history events from one item to another
   * This preserves the audit trail when merging
   */
  private async transferHistory(fromItemId: string, toItemId: string): Promise<void> {
    // Get all history events for the deleted item
    const historyEvents = await this.db
      .select()
      .from(itemHistory)
      .where(eq(itemHistory.itemId, fromItemId));

    // Update each event to point to the surviving item
    // Add metadata to indicate it was transferred
    for (const event of historyEvents) {
      await this.db
        .update(itemHistory)
        .set({
          itemId: toItemId,
          metadata: {
            ...((event.metadata as Record<string, unknown>) || {}),
            transferredFromItemId: fromItemId,
            transferredDuringMerge: true,
          },
        })
        .where(eq(itemHistory.id, event.id));
    }
  }

  /**
   * Dismiss a duplicate pair - mark as "not duplicates"
   * Returns the pair info to be stored client-side or in user preferences
   */
  dismissDuplicatePair(item1Id: string, item2Id: string): DismissedPair {
    // Sort IDs to ensure consistent pair identification
    const [sortedId1, sortedId2] = [item1Id, item2Id].sort();

    return {
      item1Id: sortedId1,
      item2Id: sortedId2,
      dismissedAt: new Date().toISOString(),
    };
  }

  /**
   * Check if a pair has been dismissed
   */
  isPairDismissed(
    item1Id: string,
    item2Id: string,
    dismissedPairs: DismissedPair[]
  ): boolean {
    const [sortedId1, sortedId2] = [item1Id, item2Id].sort();

    return dismissedPairs.some(
      (pair) => pair.item1Id === sortedId1 && pair.item2Id === sortedId2
    );
  }

  /**
   * Get items by IDs for merge preview
   */
  async getItemsForMerge(userId: string, itemIds: string[]) {
    return this.db.query.items.findMany({
      where: and(eq(items.userId, userId), inArray(items.id, itemIds)),
      with: {
        currentBuilding: true,
        currentLocation: true,
        currentContainer: true,
      },
    });
  }
}

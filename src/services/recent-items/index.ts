import { Database } from '@/db/client';
import { items } from '@/db/schema';
import { eq, desc, and, sql, inArray } from 'drizzle-orm';

/**
 * Recent Items Service
 * Tracks and retrieves recently accessed items for dashboard and search features.
 * Core principle: Fast access to frequently used items improves user experience.
 */

export interface RecentItemsOptions {
  limit?: number; // Default 10, max 50
  includeViewed?: boolean; // Include items viewed (default true)
  includeAdded?: boolean; // Include recently added items (default true)
}

export interface RecentItem {
  id: string;
  name: string;
  category: string | null;
  images: string[];
  state: string | null;
  value: string | null;
  currentPropertyId: string | null;
  currentLocationId: string | null;
  lastAccessedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  accessType: 'viewed' | 'added' | 'edited';
}

export class RecentItemsService {
  constructor(private db: Database) {}

  /**
   * Record that an item was accessed (viewed or edited)
   * Updates the lastAccessedAt timestamp on the item
   */
  async recordAccess(itemId: string, accessType: 'view' | 'edit' = 'view'): Promise<void> {
    const now = new Date();

    const [updated] = await this.db
      .update(items)
      .set({
        lastAccessedAt: now,
        // If editing, also update updatedAt
        ...(accessType === 'edit' ? { updatedAt: now } : {}),
      })
      .where(eq(items.id, itemId))
      .returning({ id: items.id });

    if (!updated) {
      throw new Error('Item not found');
    }
  }

  /**
   * Get recently accessed items for a user
   * Combines recently viewed/edited items with recently added items
   * Sorted by most recent access first
   *
   * @param userId - The user ID to get recent items for
   * @param options - Configuration options
   * @returns Array of recent items with access type
   */
  async getRecentItems(
    userId: string,
    options: RecentItemsOptions = {}
  ): Promise<RecentItem[]> {
    const limit = Math.min(Math.max(1, options.limit ?? 10), 50);
    const includeViewed = options.includeViewed ?? true;
    const includeAdded = options.includeAdded ?? true;

    // Get items sorted by most recent activity (lastAccessedAt or createdAt)
    const userItems = await this.db
      .select({
        id: items.id,
        name: items.name,
        category: items.category,
        images: items.images,
        state: items.state,
        value: items.value,
        currentPropertyId: items.currentPropertyId,
        currentLocationId: items.currentLocationId,
        lastAccessedAt: items.lastAccessedAt,
        createdAt: items.createdAt,
        updatedAt: items.updatedAt,
      })
      .from(items)
      .where(eq(items.userId, userId))
      .orderBy(
        desc(sql`COALESCE(${items.lastAccessedAt}, ${items.createdAt})`)
      )
      .limit(limit * 2); // Get more than needed to allow filtering

    // Map items to RecentItem format with access type
    const recentItems: RecentItem[] = [];
    const seenIds = new Set<string>();

    for (const item of userItems) {
      if (seenIds.has(item.id)) continue;

      // Determine access type
      let accessType: 'viewed' | 'added' | 'edited';

      if (item.lastAccessedAt) {
        // Item has been accessed
        const accessTime = item.lastAccessedAt.getTime();
        const updateTime = item.updatedAt.getTime();
        const createTime = item.createdAt.getTime();

        // If accessed within 1 second of update (and not creation), it was an edit
        if (Math.abs(accessTime - updateTime) < 1000 && Math.abs(updateTime - createTime) > 1000) {
          accessType = 'edited';
        } else {
          accessType = 'viewed';
        }

        if (!includeViewed && accessType === 'viewed') continue;
      } else {
        // Item was never explicitly accessed, just added
        accessType = 'added';
        if (!includeAdded) continue;
      }

      seenIds.add(item.id);
      recentItems.push({
        id: item.id,
        name: item.name,
        category: item.category,
        images: (item.images as string[]) || [],
        state: item.state,
        value: item.value,
        currentPropertyId: item.currentPropertyId,
        currentLocationId: item.currentLocationId,
        lastAccessedAt: item.lastAccessedAt,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        accessType,
      });

      if (recentItems.length >= limit) break;
    }

    return recentItems;
  }

  /**
   * Clear recent access history for a user
   * Resets lastAccessedAt to null for all user's items
   *
   * @param userId - The user ID to clear history for
   * @returns Number of items cleared
   */
  async clearRecentHistory(userId: string): Promise<number> {
    const result = await this.db
      .update(items)
      .set({ lastAccessedAt: null })
      .where(eq(items.userId, userId))
      .returning({ id: items.id });

    return result.length;
  }

  /**
   * Clear recent access history for specific items
   *
   * @param itemIds - Array of item IDs to clear
   * @returns Number of items cleared
   */
  async clearRecentHistoryForItems(itemIds: string[]): Promise<number> {
    if (itemIds.length === 0) return 0;

    const result = await this.db
      .update(items)
      .set({ lastAccessedAt: null })
      .where(inArray(items.id, itemIds))
      .returning({ id: items.id });

    return result.length;
  }

  /**
   * Get count of recently accessed items (within last 24 hours)
   *
   * @param userId - The user ID
   * @returns Count of recently accessed items
   */
  async getRecentAccessCount(userId: string): Promise<number> {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const result = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          sql`${items.lastAccessedAt} >= ${oneDayAgo}`
        )
      );

    return result[0]?.count ?? 0;
  }
}

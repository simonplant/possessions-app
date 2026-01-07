import { Database } from '@/db/client';
import { items } from '@/db/schema';
import { eq, ilike, or, and } from 'drizzle-orm';

/**
 * Search Service
 * Provides full-text and filtered search capabilities
 */
export class SearchService {
  constructor(private db: Database) {}

  async searchItems(userId: string, query: string, filters?: {
    category?: string;
    state?: string;
    minValue?: number;
    maxValue?: number;
  }) {
    const conditions = [eq(items.userId, userId)];

    // Text search
    if (query) {
      conditions.push(
        or(
          ilike(items.name, `%${query}%`),
          ilike(items.description, `%${query}%`),
          ilike(items.category, `%${query}%`)
        )!
      );
    }

    // Filters
    if (filters?.category) {
      conditions.push(eq(items.category, filters.category));
    }
    if (filters?.state) {
      conditions.push(eq(items.state, filters.state as any));
    }

    return await this.db.query.items.findMany({
      where: and(...conditions),
    });
  }

  async getItemsByLocation(userId: string, locationId?: string, containerId?: string) {
    const conditions = [eq(items.userId, userId)];

    if (locationId) {
      conditions.push(eq(items.currentLocationId, locationId));
    }
    if (containerId) {
      conditions.push(eq(items.currentContainerId, containerId));
    }

    return await this.db.query.items.findMany({
      where: and(...conditions),
    });
  }
}

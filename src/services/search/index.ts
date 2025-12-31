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
    status?: string;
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
    if (filters?.status) {
      conditions.push(eq(items.status, filters.status as any));
    }

    return await this.db.query.items.findMany({
      where: and(...conditions),
    });
  }

  async getItemsByLocation(userId: string, roomId?: string, boxId?: string) {
    const conditions = [eq(items.userId, userId)];

    if (roomId) {
      conditions.push(eq(items.roomId, roomId));
    }
    if (boxId) {
      conditions.push(eq(items.boxId, boxId));
    }

    return await this.db.query.items.findMany({
      where: and(...conditions),
    });
  }
}

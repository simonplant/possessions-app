import { Database } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and, inArray, sql } from 'drizzle-orm';
import { HistoryService } from '@/services/history';

/**
 * Predefined Category Taxonomy
 *
 * 15+ common categories for household inventory management.
 * Users can also create custom categories.
 */
export const CATEGORY_TAXONOMY = {
  // Living & Entertainment
  FURNITURE: 'Furniture',
  ELECTRONICS: 'Electronics',
  APPLIANCES: 'Appliances',

  // Personal Items
  CLOTHING: 'Clothing',
  JEWELRY: 'Jewelry',
  ACCESSORIES: 'Accessories',

  // Hobbies & Recreation
  SPORTS: 'Sports & Fitness',
  BOOKS: 'Books & Media',
  TOYS: 'Toys & Games',
  COLLECTIBLES: 'Collectibles',
  ART: 'Art & Decor',
  MUSIC: 'Musical Instruments',

  // Home & Garden
  KITCHEN: 'Kitchen & Dining',
  BEDDING: 'Bedding & Linens',
  TOOLS: 'Tools & Hardware',
  OUTDOOR: 'Outdoor & Garden',

  // Documents & Office
  DOCUMENTS: 'Documents',
  OFFICE: 'Office Supplies',

  // Specialty
  VEHICLES: 'Vehicles',
  PETS: 'Pet Supplies',
  OTHER: 'Other',
} as const;

export type CategoryKey = keyof typeof CATEGORY_TAXONOMY;
export type CategoryValue = (typeof CATEGORY_TAXONOMY)[CategoryKey];

/**
 * Get all predefined categories as an array
 */
export function getPredefinedCategories(): { key: CategoryKey; value: CategoryValue }[] {
  return Object.entries(CATEGORY_TAXONOMY).map(([key, value]) => ({
    key: key as CategoryKey,
    value: value as CategoryValue,
  }));
}

/**
 * Check if a category is a predefined taxonomy category
 */
export function isPredefinedCategory(category: string): boolean {
  return Object.values(CATEGORY_TAXONOMY).includes(category as CategoryValue);
}

/**
 * Categorization Service
 *
 * Handles category assignment and management for items.
 * Supports both predefined taxonomy categories and custom user categories.
 */
export class CategorizationService {
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  /**
   * Get all predefined categories
   */
  getPredefinedCategories(): { key: CategoryKey; value: CategoryValue }[] {
    return getPredefinedCategories();
  }

  /**
   * Get custom categories used by a user (categories not in predefined taxonomy)
   */
  async getUserCustomCategories(userId: string): Promise<string[]> {
    const predefinedValues = Object.values(CATEGORY_TAXONOMY);

    const result = await this.db
      .selectDistinct({ category: items.category })
      .from(items)
      .where(eq(items.userId, userId));

    return result
      .map((r) => r.category)
      .filter((c): c is string => c !== null && !predefinedValues.includes(c as CategoryValue));
  }

  /**
   * Get all categories used by a user (both predefined and custom)
   */
  async getUserCategories(userId: string): Promise<string[]> {
    const result = await this.db
      .selectDistinct({ category: items.category })
      .from(items)
      .where(eq(items.userId, userId));

    return result.map((r) => r.category).filter((c): c is string => c !== null);
  }

  /**
   * Get category usage statistics for a user
   */
  async getCategoryStats(
    userId: string
  ): Promise<{ category: string; count: number; isPredefined: boolean }[]> {
    const result = await this.db
      .select({
        category: items.category,
        count: sql<number>`count(*)::int`,
      })
      .from(items)
      .where(eq(items.userId, userId))
      .groupBy(items.category);

    return result
      .filter((r) => r.category !== null)
      .map((r) => ({
        category: r.category!,
        count: r.count,
        isPredefined: isPredefinedCategory(r.category!),
      }))
      .sort((a, b) => b.count - a.count);
  }

  /**
   * Assign category to a single item with history tracking
   */
  async assignCategory(params: {
    itemId: string;
    userId: string;
    category: string;
    subCategory?: string;
    actorId?: string;
    notes?: string;
  }): Promise<typeof items.$inferSelect> {
    // Get existing item to verify ownership and capture previous state
    const existingItem = await this.db.query.items.findFirst({
      where: and(eq(items.id, params.itemId), eq(items.userId, params.userId)),
    });

    if (!existingItem) {
      throw new Error('Item not found or access denied');
    }

    const previousCategory = existingItem.category;

    // Update item category
    const [updated] = await this.db
      .update(items)
      .set({
        category: params.category,
        subCategory: params.subCategory ?? existingItem.subCategory,
        updatedAt: new Date(),
      })
      .where(and(eq(items.id, params.itemId), eq(items.userId, params.userId)))
      .returning();

    // Log history event if category changed
    if (previousCategory !== params.category) {
      await this.historyService.recordEvent({
        itemId: params.itemId,
        eventType: 'updated',
        actorId: params.actorId || params.userId,
        metadata: {
          field: 'category',
          previousValue: previousCategory,
          newValue: params.category,
          subCategory: params.subCategory,
        },
        notes: params.notes || `Category changed from "${previousCategory || 'none'}" to "${params.category}"`,
      });
    }

    return updated;
  }

  /**
   * Bulk assign category to multiple items atomically
   */
  async bulkAssignCategory(params: {
    itemIds: string[];
    userId: string;
    category: string;
    subCategory?: string;
    actorId?: string;
    notes?: string;
  }): Promise<{ updated: number; items: (typeof items.$inferSelect)[] }> {
    if (params.itemIds.length === 0) {
      return { updated: 0, items: [] };
    }

    // Verify all items belong to the user
    const existingItems = await this.db.query.items.findMany({
      where: and(eq(items.userId, params.userId), inArray(items.id, params.itemIds)),
    });

    if (existingItems.length !== params.itemIds.length) {
      const foundIds = new Set(existingItems.map((i) => i.id));
      const missingIds = params.itemIds.filter((id) => !foundIds.has(id));
      throw new Error(`Items not found or access denied: ${missingIds.join(', ')}`);
    }

    // Update all items atomically
    const updatedItems = await this.db
      .update(items)
      .set({
        category: params.category,
        subCategory: params.subCategory,
        updatedAt: new Date(),
      })
      .where(and(eq(items.userId, params.userId), inArray(items.id, params.itemIds)))
      .returning();

    // Log history events for items where category changed
    const historyPromises = existingItems
      .filter((item) => item.category !== params.category)
      .map((item) =>
        this.historyService.recordEvent({
          itemId: item.id,
          eventType: 'updated',
          actorId: params.actorId || params.userId,
          metadata: {
            field: 'category',
            previousValue: item.category,
            newValue: params.category,
            bulkOperation: true,
            bulkSize: params.itemIds.length,
          },
          notes:
            params.notes ||
            `Category changed from "${item.category || 'none'}" to "${params.category}" (bulk update)`,
        })
      );

    await Promise.all(historyPromises);

    return { updated: updatedItems.length, items: updatedItems };
  }

  /**
   * Get items by category for a user
   */
  async getItemsByCategory(
    userId: string,
    category: string
  ): Promise<(typeof items.$inferSelect)[]> {
    return this.db.query.items.findMany({
      where: and(eq(items.userId, userId), eq(items.category, category)),
      orderBy: (items, { desc }) => [desc(items.updatedAt)],
    });
  }

  /**
   * Get items without a category for a user
   */
  async getUncategorizedItems(userId: string): Promise<(typeof items.$inferSelect)[]> {
    return this.db
      .select()
      .from(items)
      .where(and(eq(items.userId, userId), sql`${items.category} IS NULL`));
  }

  /**
   * Rename a custom category across all items (useful for fixing typos or consolidating)
   */
  async renameCategory(params: {
    userId: string;
    oldCategory: string;
    newCategory: string;
    actorId?: string;
  }): Promise<{ updated: number }> {
    // Find all items with the old category
    const itemsWithCategory = await this.db.query.items.findMany({
      where: and(eq(items.userId, params.userId), eq(items.category, params.oldCategory)),
    });

    if (itemsWithCategory.length === 0) {
      return { updated: 0 };
    }

    // Update all items
    await this.db
      .update(items)
      .set({
        category: params.newCategory,
        updatedAt: new Date(),
      })
      .where(and(eq(items.userId, params.userId), eq(items.category, params.oldCategory)));

    // Log history events for all affected items
    const historyPromises = itemsWithCategory.map((item) =>
      this.historyService.recordEvent({
        itemId: item.id,
        eventType: 'updated',
        actorId: params.actorId || params.userId,
        metadata: {
          field: 'category',
          previousValue: params.oldCategory,
          newValue: params.newCategory,
          categoryRename: true,
        },
        notes: `Category renamed from "${params.oldCategory}" to "${params.newCategory}"`,
      })
    );

    await Promise.all(historyPromises);

    return { updated: itemsWithCategory.length };
  }

  /**
   * Get suggested category based on item name using simple keyword matching
   * This provides basic auto-categorization for common items
   */
  suggestCategory(itemName: string): CategoryValue | null {
    const name = itemName.toLowerCase();

    // Electronics
    if (
      /\b(tv|television|laptop|computer|phone|tablet|camera|speaker|headphone|monitor|keyboard|mouse|console|playstation|xbox|nintendo|iphone|samsung|wireless)\b/i.test(
        name
      )
    ) {
      return CATEGORY_TAXONOMY.ELECTRONICS;
    }

    // Furniture
    if (
      /\b(sofa|couch|chair|table|desk|bed|dresser|cabinet|shelf|bookcase|nightstand|ottoman|bench)\b/.test(
        name
      )
    ) {
      return CATEGORY_TAXONOMY.FURNITURE;
    }

    // Appliances
    if (
      /\b(refrigerator|fridge|washer|washing|dryer|dishwasher|microwave|oven|stove|toaster|blender|mixer|vacuum|air conditioner|heater|fan)\b/i.test(
        name
      )
    ) {
      return CATEGORY_TAXONOMY.APPLIANCES;
    }

    // Kitchen
    if (
      /\b(pan|pot|knife|fork|spoon|plate|bowl|cup|mug|glass|utensil|cookware|bakeware)\b/.test(name)
    ) {
      return CATEGORY_TAXONOMY.KITCHEN;
    }

    // Clothing
    if (
      /\b(shirt|pants|dress|jacket|coat|shoes|boots|hat|sweater|jeans|shorts|skirt|suit|tie)\b/.test(
        name
      )
    ) {
      return CATEGORY_TAXONOMY.CLOTHING;
    }

    // Books & Media
    if (/\b(book|novel|magazine|dvd|blu-ray|vinyl|record|cd|album)\b/.test(name)) {
      return CATEGORY_TAXONOMY.BOOKS;
    }

    // Tools
    if (
      /\b(hammer|screwdriver|drill|saw|wrench|pliers|toolbox|level|tape measure)\b/.test(name)
    ) {
      return CATEGORY_TAXONOMY.TOOLS;
    }

    // Sports
    if (
      /\b(bike|bicycle|treadmill|weights|dumbbell|yoga|golf|tennis|basketball|soccer|football|baseball)\b/.test(
        name
      )
    ) {
      return CATEGORY_TAXONOMY.SPORTS;
    }

    // Jewelry
    if (/\b(ring|necklace|bracelet|earring|watch|pendant|brooch|cufflink)\b/.test(name)) {
      return CATEGORY_TAXONOMY.JEWELRY;
    }

    // Toys
    if (/\b(toy|lego|puzzle|doll|action figure|board game|plush)\b/.test(name)) {
      return CATEGORY_TAXONOMY.TOYS;
    }

    // Art
    if (/\b(painting|print|sculpture|vase|frame|picture|poster|canvas)\b/.test(name)) {
      return CATEGORY_TAXONOMY.ART;
    }

    // Musical Instruments
    if (
      /\b(guitar|piano|keyboard|violin|drum|trumpet|saxophone|flute|ukulele|bass)\b/.test(name)
    ) {
      return CATEGORY_TAXONOMY.MUSIC;
    }

    // Outdoor
    if (
      /\b(lawn|garden|grill|bbq|patio|outdoor|umbrella|hose|shovel|rake|mower)\b/.test(name)
    ) {
      return CATEGORY_TAXONOMY.OUTDOOR;
    }

    // Bedding
    if (
      /\b(pillow|blanket|sheet|comforter|duvet|mattress|towel|curtain|rug)\b/.test(name)
    ) {
      return CATEGORY_TAXONOMY.BEDDING;
    }

    // Pet Supplies
    if (/\b(pet|dog|cat|cage|leash|aquarium|terrarium|pet food|litter)\b/.test(name)) {
      return CATEGORY_TAXONOMY.PETS;
    }

    return null;
  }
}

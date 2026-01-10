/**
 * CategorizationService Unit Tests
 *
 * Tests for category assignment and management operations
 */

import {
  CategorizationService,
  CATEGORY_TAXONOMY,
  getPredefinedCategories,
  isPredefinedCategory,
} from '@/services/categorization';
import {
  getTestDb,
  cleanDatabase,
  closeTestDb,
  createTestUser,
  createTestItem,
} from '@/lib/test-utils/database';

describe('CategorizationService', () => {
  let service: CategorizationService;
  let testUserId: string;

  beforeAll(async () => {
    const db = getTestDb();
    service = new CategorizationService(db);
  });

  beforeEach(async () => {
    await cleanDatabase();
    const user = await createTestUser();
    testUserId = user.id;
  });

  afterAll(async () => {
    await closeTestDb();
  });

  describe('Predefined Categories', () => {
    it('should return predefined categories', () => {
      const categories = service.getPredefinedCategories();

      expect(categories).toBeDefined();
      expect(Array.isArray(categories)).toBe(true);
      expect(categories.length).toBeGreaterThanOrEqual(15); // Acceptance criteria: 15+ categories
    });

    it('should include required category types', () => {
      const categories = service.getPredefinedCategories();
      const values = categories.map((c) => c.value);

      // Check for essential categories
      expect(values).toContain('Furniture');
      expect(values).toContain('Electronics');
      expect(values).toContain('Clothing');
      expect(values).toContain('Kitchen & Dining');
      expect(values).toContain('Books & Media');
    });

    it('should have unique category keys and values', () => {
      const categories = service.getPredefinedCategories();
      const keys = categories.map((c) => c.key);
      const values = categories.map((c) => c.value);

      expect(new Set(keys).size).toBe(keys.length);
      expect(new Set(values).size).toBe(values.length);
    });
  });

  describe('isPredefinedCategory helper', () => {
    it('should return true for predefined categories', () => {
      expect(isPredefinedCategory('Furniture')).toBe(true);
      expect(isPredefinedCategory('Electronics')).toBe(true);
      expect(isPredefinedCategory('Clothing')).toBe(true);
    });

    it('should return false for custom categories', () => {
      expect(isPredefinedCategory('My Custom Category')).toBe(false);
      expect(isPredefinedCategory('')).toBe(false);
      expect(isPredefinedCategory('Random String')).toBe(false);
    });
  });

  describe('getPredefinedCategories helper', () => {
    it('should return an array of key-value pairs', () => {
      const categories = getPredefinedCategories();

      expect(Array.isArray(categories)).toBe(true);
      categories.forEach((cat) => {
        expect(cat).toHaveProperty('key');
        expect(cat).toHaveProperty('value');
        expect(typeof cat.key).toBe('string');
        expect(typeof cat.value).toBe('string');
      });
    });
  });

  describe('assignCategory', () => {
    it('should assign a predefined category to an item', async () => {
      const item = await createTestItem(testUserId, { name: 'Coffee Maker' });

      const updated = await service.assignCategory({
        itemId: item.id,
        userId: testUserId,
        category: CATEGORY_TAXONOMY.KITCHEN,
      });

      expect(updated.category).toBe('Kitchen & Dining');
    });

    it('should assign a custom category to an item', async () => {
      const item = await createTestItem(testUserId, { name: 'Vintage Record' });

      const updated = await service.assignCategory({
        itemId: item.id,
        userId: testUserId,
        category: 'Vintage Items',
      });

      expect(updated.category).toBe('Vintage Items');
    });

    it('should assign a subcategory along with category', async () => {
      const item = await createTestItem(testUserId, { name: 'iPhone' });

      const updated = await service.assignCategory({
        itemId: item.id,
        userId: testUserId,
        category: CATEGORY_TAXONOMY.ELECTRONICS,
        subCategory: 'Smartphones',
      });

      expect(updated.category).toBe('Electronics');
      expect(updated.subCategory).toBe('Smartphones');
    });

    it('should throw error when item not found', async () => {
      await expect(
        service.assignCategory({
          itemId: '00000000-0000-0000-0000-000000000000',
          userId: testUserId,
          category: 'Electronics',
        })
      ).rejects.toThrow('Item not found or access denied');
    });

    it('should throw error when user does not own the item', async () => {
      const otherUser = await createTestUser({ email: 'other@test.com' });
      const item = await createTestItem(otherUser.id, { name: 'Other User Item' });

      await expect(
        service.assignCategory({
          itemId: item.id,
          userId: testUserId,
          category: 'Electronics',
        })
      ).rejects.toThrow('Item not found or access denied');
    });

    it('should update item updatedAt timestamp', async () => {
      const item = await createTestItem(testUserId, { name: 'Laptop' });
      const originalUpdatedAt = item.updatedAt;

      // Small delay to ensure time difference
      await new Promise((resolve) => setTimeout(resolve, 10));

      const updated = await service.assignCategory({
        itemId: item.id,
        userId: testUserId,
        category: 'Electronics',
      });

      expect(updated.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt.getTime());
    });
  });

  describe('bulkAssignCategory', () => {
    it('should assign category to multiple items atomically', async () => {
      const item1 = await createTestItem(testUserId, { name: 'Item 1' });
      const item2 = await createTestItem(testUserId, { name: 'Item 2' });
      const item3 = await createTestItem(testUserId, { name: 'Item 3' });

      const result = await service.bulkAssignCategory({
        itemIds: [item1.id, item2.id, item3.id],
        userId: testUserId,
        category: 'Collectibles',
      });

      expect(result.updated).toBe(3);
      expect(result.items).toHaveLength(3);
      result.items.forEach((item) => {
        expect(item.category).toBe('Collectibles');
      });
    });

    it('should return 0 updated for empty itemIds array', async () => {
      const result = await service.bulkAssignCategory({
        itemIds: [],
        userId: testUserId,
        category: 'Electronics',
      });

      expect(result.updated).toBe(0);
      expect(result.items).toHaveLength(0);
    });

    it('should throw error if any item is not owned by user', async () => {
      const otherUser = await createTestUser({ email: 'other@test.com' });
      const item1 = await createTestItem(testUserId, { name: 'My Item' });
      const item2 = await createTestItem(otherUser.id, { name: 'Other Item' });

      await expect(
        service.bulkAssignCategory({
          itemIds: [item1.id, item2.id],
          userId: testUserId,
          category: 'Electronics',
        })
      ).rejects.toThrow(/Items not found or access denied/);
    });

    it('should assign subcategory in bulk operations', async () => {
      const item1 = await createTestItem(testUserId, { name: 'Phone 1' });
      const item2 = await createTestItem(testUserId, { name: 'Phone 2' });

      const result = await service.bulkAssignCategory({
        itemIds: [item1.id, item2.id],
        userId: testUserId,
        category: 'Electronics',
        subCategory: 'Smartphones',
      });

      expect(result.updated).toBe(2);
      result.items.forEach((item) => {
        expect(item.category).toBe('Electronics');
        expect(item.subCategory).toBe('Smartphones');
      });
    });
  });

  describe('getItemsByCategory', () => {
    it('should return all items in a specific category', async () => {
      await createTestItem(testUserId, { name: 'Laptop', category: 'Electronics' });
      await createTestItem(testUserId, { name: 'Phone', category: 'Electronics' });
      await createTestItem(testUserId, { name: 'Couch', category: 'Furniture' });

      const electronics = await service.getItemsByCategory(testUserId, 'Electronics');

      expect(electronics).toHaveLength(2);
      expect(electronics.map((i) => i.name).sort()).toEqual(['Laptop', 'Phone']);
    });

    it('should return empty array when no items match category', async () => {
      await createTestItem(testUserId, { name: 'Laptop', category: 'Electronics' });

      const furniture = await service.getItemsByCategory(testUserId, 'Furniture');

      expect(furniture).toHaveLength(0);
    });

    it('should only return items owned by the user', async () => {
      const otherUser = await createTestUser({ email: 'other@test.com' });
      await createTestItem(testUserId, { name: 'My Laptop', category: 'Electronics' });
      await createTestItem(otherUser.id, { name: 'Other Laptop', category: 'Electronics' });

      const items = await service.getItemsByCategory(testUserId, 'Electronics');

      expect(items).toHaveLength(1);
      expect(items[0].name).toBe('My Laptop');
    });
  });

  describe('getUncategorizedItems', () => {
    it('should return items without a category', async () => {
      await createTestItem(testUserId, { name: 'Categorized', category: 'Electronics' });
      await createTestItem(testUserId, { name: 'Uncategorized 1' });
      await createTestItem(testUserId, { name: 'Uncategorized 2' });

      const uncategorized = await service.getUncategorizedItems(testUserId);

      expect(uncategorized).toHaveLength(2);
      expect(uncategorized.map((i) => i.name).sort()).toEqual([
        'Uncategorized 1',
        'Uncategorized 2',
      ]);
    });
  });

  describe('getUserCustomCategories', () => {
    it('should return only custom (non-predefined) categories', async () => {
      await createTestItem(testUserId, { name: 'Item 1', category: 'Electronics' }); // Predefined
      await createTestItem(testUserId, { name: 'Item 2', category: 'My Custom Category' });
      await createTestItem(testUserId, { name: 'Item 3', category: 'Another Custom' });

      const custom = await service.getUserCustomCategories(testUserId);

      expect(custom).toContain('My Custom Category');
      expect(custom).toContain('Another Custom');
      expect(custom).not.toContain('Electronics');
    });

    it('should return unique categories only', async () => {
      await createTestItem(testUserId, { name: 'Item 1', category: 'Custom A' });
      await createTestItem(testUserId, { name: 'Item 2', category: 'Custom A' });
      await createTestItem(testUserId, { name: 'Item 3', category: 'Custom A' });

      const custom = await service.getUserCustomCategories(testUserId);

      expect(custom.filter((c) => c === 'Custom A')).toHaveLength(1);
    });
  });

  describe('getUserCategories', () => {
    it('should return all categories used by the user', async () => {
      await createTestItem(testUserId, { name: 'Item 1', category: 'Electronics' });
      await createTestItem(testUserId, { name: 'Item 2', category: 'My Custom' });
      await createTestItem(testUserId, { name: 'Item 3' }); // No category

      const categories = await service.getUserCategories(testUserId);

      expect(categories).toContain('Electronics');
      expect(categories).toContain('My Custom');
      expect(categories).toHaveLength(2); // Should not include null
    });
  });

  describe('getCategoryStats', () => {
    it('should return category usage statistics', async () => {
      await createTestItem(testUserId, { name: 'Item 1', category: 'Electronics' });
      await createTestItem(testUserId, { name: 'Item 2', category: 'Electronics' });
      await createTestItem(testUserId, { name: 'Item 3', category: 'Electronics' });
      await createTestItem(testUserId, { name: 'Item 4', category: 'Furniture' });

      const stats = await service.getCategoryStats(testUserId);

      expect(stats).toHaveLength(2);

      const electronicsStats = stats.find((s) => s.category === 'Electronics');
      const furnitureStats = stats.find((s) => s.category === 'Furniture');

      expect(electronicsStats?.count).toBe(3);
      expect(electronicsStats?.isPredefined).toBe(true);
      expect(furnitureStats?.count).toBe(1);
      expect(furnitureStats?.isPredefined).toBe(true);
    });

    it('should mark custom categories as not predefined', async () => {
      await createTestItem(testUserId, { name: 'Item 1', category: 'My Custom Category' });

      const stats = await service.getCategoryStats(testUserId);

      expect(stats).toHaveLength(1);
      expect(stats[0].category).toBe('My Custom Category');
      expect(stats[0].isPredefined).toBe(false);
    });

    it('should sort by count descending', async () => {
      await createTestItem(testUserId, { name: 'Item 1', category: 'A' });
      await createTestItem(testUserId, { name: 'Item 2', category: 'B' });
      await createTestItem(testUserId, { name: 'Item 3', category: 'B' });
      await createTestItem(testUserId, { name: 'Item 4', category: 'C' });
      await createTestItem(testUserId, { name: 'Item 5', category: 'C' });
      await createTestItem(testUserId, { name: 'Item 6', category: 'C' });

      const stats = await service.getCategoryStats(testUserId);

      expect(stats[0].count).toBeGreaterThanOrEqual(stats[1].count);
      expect(stats[1].count).toBeGreaterThanOrEqual(stats[2].count);
    });
  });

  describe('renameCategory', () => {
    it('should rename a category across all items', async () => {
      await createTestItem(testUserId, { name: 'Item 1', category: 'Old Category' });
      await createTestItem(testUserId, { name: 'Item 2', category: 'Old Category' });
      await createTestItem(testUserId, { name: 'Item 3', category: 'Other Category' });

      const result = await service.renameCategory({
        userId: testUserId,
        oldCategory: 'Old Category',
        newCategory: 'New Category',
      });

      expect(result.updated).toBe(2);

      const newCategoryItems = await service.getItemsByCategory(testUserId, 'New Category');
      const oldCategoryItems = await service.getItemsByCategory(testUserId, 'Old Category');

      expect(newCategoryItems).toHaveLength(2);
      expect(oldCategoryItems).toHaveLength(0);
    });

    it('should return 0 if no items have the old category', async () => {
      await createTestItem(testUserId, { name: 'Item 1', category: 'Other' });

      const result = await service.renameCategory({
        userId: testUserId,
        oldCategory: 'Non-existent',
        newCategory: 'New',
      });

      expect(result.updated).toBe(0);
    });
  });

  describe('suggestCategory', () => {
    it('should suggest Electronics for electronic items', () => {
      expect(service.suggestCategory('iPhone 15 Pro')).toBe('Electronics');
      expect(service.suggestCategory('Samsung TV')).toBe('Electronics');
      expect(service.suggestCategory('Laptop Computer')).toBe('Electronics');
      expect(service.suggestCategory('Wireless Speaker')).toBe('Electronics');
    });

    it('should suggest Furniture for furniture items', () => {
      expect(service.suggestCategory('Leather Sofa')).toBe('Furniture');
      expect(service.suggestCategory('Dining Table')).toBe('Furniture');
      expect(service.suggestCategory('Office Desk Chair')).toBe('Furniture');
    });

    it('should suggest Appliances for appliance items', () => {
      expect(service.suggestCategory('Refrigerator')).toBe('Appliances');
      expect(service.suggestCategory('Washing Machine')).toBe('Appliances');
      expect(service.suggestCategory('Microwave Oven')).toBe('Appliances');
    });

    it('should suggest Kitchen & Dining for kitchen items', () => {
      expect(service.suggestCategory('Frying Pan')).toBe('Kitchen & Dining');
      expect(service.suggestCategory('Kitchen Knife Set')).toBe('Kitchen & Dining');
    });

    it('should suggest Clothing for clothing items', () => {
      expect(service.suggestCategory('Winter Jacket')).toBe('Clothing');
      expect(service.suggestCategory('Blue Jeans')).toBe('Clothing');
    });

    it('should suggest Books & Media for media items', () => {
      expect(service.suggestCategory('Harry Potter Book')).toBe('Books & Media');
      expect(service.suggestCategory('DVD Collection')).toBe('Books & Media');
    });

    it('should suggest Tools & Hardware for tools', () => {
      expect(service.suggestCategory('Electric Drill')).toBe('Tools & Hardware');
      expect(service.suggestCategory('Hammer')).toBe('Tools & Hardware');
    });

    it('should suggest Sports & Fitness for sports items', () => {
      expect(service.suggestCategory('Mountain Bike')).toBe('Sports & Fitness');
      expect(service.suggestCategory('Treadmill')).toBe('Sports & Fitness');
    });

    it('should suggest Jewelry for jewelry items', () => {
      expect(service.suggestCategory('Gold Ring')).toBe('Jewelry');
      expect(service.suggestCategory('Diamond Necklace')).toBe('Jewelry');
    });

    it('should return null for unrecognized items', () => {
      expect(service.suggestCategory('Random Thing')).toBeNull();
      expect(service.suggestCategory('xyz123')).toBeNull();
    });
  });

  describe('CATEGORY_TAXONOMY constant', () => {
    it('should have at least 15 categories', () => {
      const categoryCount = Object.keys(CATEGORY_TAXONOMY).length;
      expect(categoryCount).toBeGreaterThanOrEqual(15);
    });

    it('should have valid keys and values', () => {
      Object.entries(CATEGORY_TAXONOMY).forEach(([key, value]) => {
        expect(typeof key).toBe('string');
        expect(typeof value).toBe('string');
        expect(key.length).toBeGreaterThan(0);
        expect(value.length).toBeGreaterThan(0);
      });
    });
  });
});

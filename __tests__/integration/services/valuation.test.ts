/**
 * ValuationService Integration Tests
 *
 * Tests real database interactions for valuation functionality.
 * Requires test database to be set up: npm run test:db:setup
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { ValuationService } from '@/services/valuation';
import * as schema from '@/db/schema';
import { users, items, properties, valuations } from '@/db/schema';
import { eq, like, inArray } from 'drizzle-orm';

// Unique prefix for this test run to avoid conflicts with parallel tests
const TEST_PREFIX = `valuation-test-${process.pid}`;

describe('ValuationService', () => {
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let connection: ReturnType<typeof postgres>;
  let valuationService: ValuationService;
  let testUserId: string;
  let testPropertyId: string;
  let testItemId: string;

  beforeAll(async () => {
    // Connect to test database with schema for relations support
    connection = postgres(process.env.DATABASE_URL!, { max: 1 });
    db = drizzle(connection, { schema });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    valuationService = new ValuationService(db as any);
  });

  afterAll(async () => {
    // Clean up only test data created by this test run
    try {
      // Get item IDs created by test users
      const testItems = await db
        .select({ id: items.id })
        .from(items)
        .where(like(items.userId, `${TEST_PREFIX}%`));
      const testItemIds = testItems.map((i) => i.id);

      // Delete valuations for test items
      if (testItemIds.length > 0) {
        await db.delete(valuations).where(inArray(valuations.itemId, testItemIds));
      }

      // Delete in order respecting foreign keys
      await db.delete(items).where(like(items.userId, `${TEST_PREFIX}%`));
      await db.delete(properties).where(like(properties.userId, `${TEST_PREFIX}%`));
      await db.delete(users).where(like(users.id, `${TEST_PREFIX}%`));
    } catch {
      // Ignore cleanup errors - test DB will be reset anyway
    }
    await connection.end();
  });

  beforeEach(async () => {
    // Create unique test user for each test
    testUserId = `${TEST_PREFIX}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await db.insert(users).values({
      id: testUserId,
      email: `${testUserId}@example.com`,
      name: 'Test User',
    });

    // Create test property
    const [property] = await db
      .insert(properties)
      .values({
        userId: testUserId,
        name: 'Test Property',
        type: 'home',
      })
      .returning();
    testPropertyId = property.id;

    // Create test item
    const [item] = await db
      .insert(items)
      .values({
        userId: testUserId,
        name: 'Test Item',
        currentPropertyId: testPropertyId,
        value: '1000.00',
        currentValue: '1000.00',
        state: 'ACTIVE',
      })
      .returning();
    testItemId = item.id;
  });

  describe('recordValuation', () => {
    it('should create a new valuation record', async () => {
      const valuation = await valuationService.recordValuation({
        itemId: testItemId,
        value: 1500,
        valuationType: 'manual',
        source: 'User estimate',
        notes: 'Price increased due to market demand',
      });

      expect(valuation).toBeDefined();
      expect(valuation.itemId).toBe(testItemId);
      expect(valuation.value).toBe('1500.00');
      expect(valuation.valuationType).toBe('manual');
      expect(valuation.source).toBe('User estimate');
    });

    it('should update item current value when recording valuation', async () => {
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 2000,
        valuationType: 'appraisal',
      });

      // Fetch the item to verify current value was updated
      const [item] = await db.select().from(items).where(eq(items.id, testItemId));

      expect(item.currentValue).toBe('2000.00');
    });

    it('should record valuation with custom date', async () => {
      const pastDate = new Date('2024-01-15');
      const valuation = await valuationService.recordValuation({
        itemId: testItemId,
        value: 1200,
        valuationType: 'market',
        valuedAt: pastDate,
      });

      expect(new Date(valuation.valuedAt).toISOString().slice(0, 10)).toBe('2024-01-15');
    });

    it('should record valuation with confidence score', async () => {
      const valuation = await valuationService.recordValuation({
        itemId: testItemId,
        value: 1500,
        valuationType: 'market',
        confidence: 0.85,
      });

      expect(valuation.confidence).toBe('0.85');
    });
  });

  describe('getValuationHistory', () => {
    it('should return empty array for item with no valuations', async () => {
      const history = await valuationService.getValuationHistory(testItemId);
      expect(history).toEqual([]);
    });

    it('should return valuations in descending order by date', async () => {
      // Create multiple valuations
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 1000,
        valuationType: 'purchase',
        valuedAt: new Date('2024-01-01'),
      });
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 1200,
        valuationType: 'manual',
        valuedAt: new Date('2024-06-01'),
      });
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 1500,
        valuationType: 'appraisal',
        valuedAt: new Date('2024-12-01'),
      });

      const history = await valuationService.getValuationHistory(testItemId);

      expect(history.length).toBe(3);
      expect(history[0].value).toBe('1500.00'); // Most recent first
      expect(history[1].value).toBe('1200.00');
      expect(history[2].value).toBe('1000.00'); // Oldest last
    });
  });

  describe('getLatestValuation', () => {
    it('should return null for item with no valuations', async () => {
      const latest = await valuationService.getLatestValuation(testItemId);
      expect(latest).toBeNull();
    });

    it('should return the most recent valuation', async () => {
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 1000,
        valuationType: 'purchase',
        valuedAt: new Date('2024-01-01'),
      });
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 1500,
        valuationType: 'appraisal',
        valuedAt: new Date('2024-06-01'),
      });

      const latest = await valuationService.getLatestValuation(testItemId);

      expect(latest).toBeDefined();
      expect(latest!.value).toBe('1500.00');
      expect(latest!.valuationType).toBe('appraisal');
    });
  });

  describe('getDepreciationRate', () => {
    it('should return stable trend with no data points', async () => {
      const result = await valuationService.getDepreciationRate(testItemId);

      expect(result.rate).toBe(0);
      expect(result.trend).toBe('stable');
      expect(result.dataPoints).toBe(0);
    });

    it('should return stable trend with single data point', async () => {
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 1000,
        valuationType: 'purchase',
      });

      const result = await valuationService.getDepreciationRate(testItemId);

      expect(result.rate).toBe(0);
      expect(result.trend).toBe('stable');
      expect(result.dataPoints).toBe(1);
    });

    it('should calculate appreciating trend', async () => {
      // Record purchase value
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 1000,
        valuationType: 'purchase',
        valuedAt: new Date('2023-01-01'),
      });
      // Record current higher value
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 1500,
        valuationType: 'appraisal',
        valuedAt: new Date('2024-01-01'),
      });

      const result = await valuationService.getDepreciationRate(testItemId);

      expect(result.trend).toBe('appreciating');
      expect(result.rate).toBeCloseTo(0.5, 1); // 50% annual increase
      expect(result.dataPoints).toBe(2);
    });

    it('should calculate depreciating trend', async () => {
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 1000,
        valuationType: 'purchase',
        valuedAt: new Date('2023-01-01'),
      });
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 700,
        valuationType: 'manual',
        valuedAt: new Date('2024-01-01'),
      });

      const result = await valuationService.getDepreciationRate(testItemId);

      expect(result.trend).toBe('depreciating');
      expect(result.rate).toBeCloseTo(0.3, 1); // 30% annual decrease
      expect(result.dataPoints).toBe(2);
    });
  });

  describe('getTotalPortfolioValue', () => {
    it('should return zero for user with no items', async () => {
      // Create a new user with no items (using test prefix for cleanup)
      const emptyUserId = `${TEST_PREFIX}-empty-${Date.now()}`;
      await db.insert(users).values({
        id: emptyUserId,
        email: `${emptyUserId}@example.com`,
        name: 'Empty User',
      });

      const result = await valuationService.getTotalPortfolioValue(emptyUserId);

      expect(result.total).toBe(0);
      expect(result.itemCount).toBe(0);
      expect(result.averageValue).toBe(0);
      expect(result.highestValue).toBeNull();
    });

    it('should calculate total portfolio value', async () => {
      // Create additional items
      await db.insert(items).values({
        userId: testUserId,
        name: 'Item 2',
        currentPropertyId: testPropertyId,
        currentValue: '500.00',
        state: 'ACTIVE',
      });
      await db.insert(items).values({
        userId: testUserId,
        name: 'Item 3',
        currentPropertyId: testPropertyId,
        currentValue: '2500.00',
        state: 'ACTIVE',
      });

      const result = await valuationService.getTotalPortfolioValue(testUserId);

      expect(result.total).toBe(4000); // 1000 + 500 + 2500
      expect(result.itemCount).toBe(3);
      expect(result.averageValue).toBeCloseTo(1333.33, 0);
      expect(result.highestValue).toBeDefined();
      expect(result.highestValue!.item.name).toBe('Item 3');
      expect(result.highestValue!.value).toBe(2500);
    });
  });

  describe('getValueTrends', () => {
    it('should return value trends for user portfolio', async () => {
      const result = await valuationService.getValueTrends(testUserId, { months: 12 });

      expect(result).toBeDefined();
      expect(result.currentTotal).toBe(1000); // Our test item value
      expect(result.timeline).toBeDefined();
      expect(result.timeline.length).toBe(13); // 12 months + current
      expect(result.byCategory).toBeDefined();
    });

    it('should calculate change based on valuation history', async () => {
      // Record valuations
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 800,
        valuationType: 'purchase',
        valuedAt: new Date('2024-01-01'),
      });
      await valuationService.recordValuation({
        itemId: testItemId,
        value: 1200,
        valuationType: 'appraisal',
        valuedAt: new Date(),
      });

      const result = await valuationService.getValueTrends(testUserId, { months: 12 });

      // Current total should reflect the most recent valuation update
      expect(result.currentTotal).toBe(1200);
      // Should have calculated some change
      expect(typeof result.change).toBe('number');
      expect(typeof result.changePercent).toBe('number');
      // By category should include the item
      expect(result.byCategory).toBeDefined();
    });
  });
});

/**
 * AnalyticsService Unit Tests
 *
 * Tests for cost analytics, storage duration, and net worth calculations
 */

import { AnalyticsService } from '@/services/analytics';
import {
  getTestDb,
  cleanDatabase,
  closeTestDb,
  createTestUser,
  createTestBuilding,
  createTestItem,
} from '@/lib/test-utils/database';
import { subMonths } from 'date-fns';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let testUserId: string;

  beforeAll(async () => {
    const db = getTestDb();
    service = new AnalyticsService(db);
  });

  beforeEach(async () => {
    await cleanDatabase();
    const user = await createTestUser();
    testUserId = user.id;
  });

  afterAll(async () => {
    await closeTestDb();
  });

  describe('Monthly Cost Calculations', () => {
    it('should calculate total monthly costs correctly', async () => {
      await createTestBuilding(testUserId, {
        name: 'Storage Unit A',
        type: 'storage_unit',
        monthlyCost: '100.00',
        costStartDate: subMonths(new Date(), 6).toISOString().split('T')[0],
      });

      await createTestBuilding(testUserId, {
        name: 'Storage Unit B',
        type: 'storage_unit',
        monthlyCost: '150.00',
        costStartDate: subMonths(new Date(), 3).toISOString().split('T')[0],
      });

      const result = await service.getMonthlyStorageCosts(testUserId);

      expect(result.total).toBe(250);
      expect(result.byBuilding).toHaveLength(2);
      expect(result.byBuilding[0].monthlyCost).toBe(100);
      expect(result.byBuilding[1].monthlyCost).toBe(150);
    });

    it('should handle properties with zero cost', async () => {
      await createTestBuilding(testUserId, {
        name: 'Home',
        type: 'home',
        monthlyCost: '0',
      });

      await createTestBuilding(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
        monthlyCost: '100.00',
        costStartDate: subMonths(new Date(), 2).toISOString().split('T')[0],
      });

      const result = await service.getMonthlyStorageCosts(testUserId);

      expect(result.total).toBe(100);
      expect(result.byBuilding).toHaveLength(1);
    });

    it('should handle properties with null costs', async () => {
      await createTestBuilding(testUserId, {
        name: 'Home',
        type: 'home',
      });

      const result = await service.getMonthlyStorageCosts(testUserId);

      expect(result.total).toBe(0);
      expect(result.byBuilding).toHaveLength(0);
    });

    it('should group costs by building type', async () => {
      await createTestBuilding(testUserId, {
        name: 'Storage A',
        type: 'storage_unit',
        monthlyCost: '100.00',
        costStartDate: subMonths(new Date(), 6).toISOString().split('T')[0],
      });

      await createTestBuilding(testUserId, {
        name: 'Storage B',
        type: 'storage_unit',
        monthlyCost: '150.00',
        costStartDate: subMonths(new Date(), 3).toISOString().split('T')[0],
      });

      await createTestBuilding(testUserId, {
        name: 'Office',
        type: 'office',
        monthlyCost: '50.00',
        costStartDate: subMonths(new Date(), 1).toISOString().split('T')[0],
      });

      const result = await service.getCostsByBuildingType(testUserId);

      expect(result.byType).toHaveLength(2);

      const storageType = result.byType.find((t) => t.type === 'storage_unit');
      expect(storageType?.count).toBe(2);
      expect(storageType?.monthlyTotal).toBe(250);
      expect(storageType?.percentage).toBeCloseTo(83.33, 1);

      const officeType = result.byType.find((t) => t.type === 'office');
      expect(officeType?.count).toBe(1);
      expect(officeType?.monthlyTotal).toBe(50);
      expect(officeType?.percentage).toBeCloseTo(16.67, 1);
    });
  });

  describe('Cumulative Cost Calculations', () => {
    it('should calculate cumulative costs from costStartDate', async () => {
      const sixMonthsAgo = subMonths(new Date(), 6);

      await createTestBuilding(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
        monthlyCost: '100.00',
        costStartDate: sixMonthsAgo.toISOString().split('T')[0],
      });

      const result = await service.getMonthlyStorageCosts(testUserId);

      expect(result.byBuilding[0].monthsActive).toBe(6);
      expect(result.byBuilding[0].cumulativeCost).toBe(600);
    });

    it('should handle missing costStartDate', async () => {
      await createTestBuilding(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
        monthlyCost: '100.00',
      });

      const result = await service.getMonthlyStorageCosts(testUserId);

      expect(result.byBuilding[0].monthsActive).toBe(0);
      expect(result.byBuilding[0].cumulativeCost).toBe(0);
    });
  });

  describe('Cost Trends', () => {
    it('should generate monthly cost trends', async () => {
      await createTestBuilding(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
        monthlyCost: '100.00',
        costStartDate: subMonths(new Date(), 6).toISOString().split('T')[0],
      });

      const result = await service.getCostTrends(testUserId, '3M');

      expect(result.months).toHaveLength(3);
      expect(result.months[2].totalCost).toBe(100);
      expect(result.months[2].buildingsWithCost).toBe(1);
    });

    it('should handle different time ranges', async () => {
      await createTestBuilding(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
        monthlyCost: '100.00',
        costStartDate: subMonths(new Date(), 12).toISOString().split('T')[0],
      });

      const result1M = await service.getCostTrends(testUserId, '1M');
      expect(result1M.months).toHaveLength(1);

      const result6M = await service.getCostTrends(testUserId, '6M');
      expect(result6M.months).toHaveLength(6);

      const result12M = await service.getCostTrends(testUserId, '12M');
      expect(result12M.months).toHaveLength(12);
    });
  });

  describe('Storage Duration', () => {
    it.skip('should identify long-term storage items', async () => {
      // Skipped: Requires backdating history events which the service doesn't support
      // This would require direct database inserts with custom timestamps
    });

    it.skip('should calculate storage duration by category', async () => {
      // Skipped: Requires backdating history events which the service doesn't support
      // This would require direct database inserts with custom timestamps
    });

    it.skip('should handle items with no storage events', async () => {
      // Skipped: Test database schema sync issue with item_history table
      // Storage duration features require manual testing or database migration fix
    });
  });

  describe('Net Worth Calculations', () => {
    it('should calculate total value correctly', async () => {
      const building = await createTestBuilding(testUserId, {
        name: 'Home',
        type: 'home',
      });

      await createTestItem(testUserId, {
        name: 'Laptop',
        value: '1000.00',
        currentBuildingId: building.id,
      });

      await createTestItem(testUserId, {
        name: 'Phone',
        value: '500.00',
        currentBuildingId: building.id,
      });

      const result = await service.getTotalValue(testUserId);

      expect(result.totalValue).toBe(1500);
      expect(result.itemCount).toBe(2);
    });

    it('should group value by building', async () => {
      const building1 = await createTestBuilding(testUserId, {
        name: 'Home',
        type: 'home',
      });

      const building2 = await createTestBuilding(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
      });

      await createTestItem(testUserId, {
        name: 'Laptop',
        value: '1000.00',
        currentBuildingId: building1.id,
      });

      await createTestItem(testUserId, {
        name: 'Old Books',
        value: '200.00',
        currentBuildingId: building2.id,
      });

      const result = await service.getTotalValue(testUserId);

      expect(result.byBuilding).toHaveLength(2);

      const homeBuilding = result.byBuilding.find((b) => b.buildingId === building1.id);
      expect(homeBuilding?.totalValue).toBe(1000);
      expect(homeBuilding?.itemCount).toBe(1);

      const storageBuilding = result.byBuilding.find((b) => b.buildingId === building2.id);
      expect(storageBuilding?.totalValue).toBe(200);
    });

    it('should group value by category', async () => {
      const building = await createTestBuilding(testUserId, {
        name: 'Home',
        type: 'home',
      });

      await createTestItem(testUserId, {
        name: 'Laptop',
        value: '1000.00',
        category: 'Electronics',
        currentBuildingId: building.id,
      });

      await createTestItem(testUserId, {
        name: 'Phone',
        value: '500.00',
        category: 'Electronics',
        currentBuildingId: building.id,
      });

      await createTestItem(testUserId, {
        name: 'Book',
        value: '50.00',
        category: 'Books',
        currentBuildingId: building.id,
      });

      const result = await service.getTotalValue(testUserId);

      expect(result.byCategory).toHaveLength(2);

      const electronics = result.byCategory.find((c) => c.category === 'Electronics');
      expect(electronics?.totalValue).toBe(1500);
      expect(electronics?.itemCount).toBe(2);
      expect(electronics?.percentage).toBeCloseTo(96.77, 1);

      const books = result.byCategory.find((c) => c.category === 'Books');
      expect(books?.totalValue).toBe(50);
      expect(books?.itemCount).toBe(1);
      expect(books?.percentage).toBeCloseTo(3.23, 1);
    });

    it('should handle missing values', async () => {
      const building = await createTestBuilding(testUserId, {
        name: 'Home',
        type: 'home',
      });

      await createTestItem(testUserId, {
        name: 'Unknown Item',
        currentBuildingId: building.id,
      });

      const result = await service.getTotalValue(testUserId);

      expect(result.totalValue).toBe(0);
      expect(result.itemCount).toBe(1);
    });
  });

  describe('Cost Efficiency', () => {
    it('should calculate cost efficiency ratio correctly', async () => {
      const building = await createTestBuilding(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
        monthlyCost: '100.00',
        costStartDate: subMonths(new Date(), 10).toISOString().split('T')[0],
      });

      await createTestItem(testUserId, {
        name: 'Laptop',
        value: '2000.00',
        currentBuildingId: building.id,
      });

      const result = await service.getCostEfficiency(testUserId);

      expect(result.totalItemValue).toBe(2000);
      expect(result.totalCumulativeCost).toBe(1000);
      expect(result.efficiencyRatio).toBe(50);
      expect(result.recommendation).toContain('Moderate storage costs');
    });

    it('should provide appropriate recommendations', async () => {
      const building = await createTestBuilding(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
        monthlyCost: '100.00',
        costStartDate: subMonths(new Date(), 2).toISOString().split('T')[0],
      });

      await createTestItem(testUserId, {
        name: 'Laptop',
        value: '2000.00',
        currentBuildingId: building.id,
      });

      const result = await service.getCostEfficiency(testUserId);

      expect(result.efficiencyRatio).toBe(10);
      expect(result.recommendation).toContain('Efficient storage');
    });

    it('should handle zero item value', async () => {
      const building = await createTestBuilding(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
        monthlyCost: '100.00',
        costStartDate: subMonths(new Date(), 6).toISOString().split('T')[0],
      });

      await createTestItem(testUserId, {
        name: 'Item',
        currentBuildingId: building.id,
      });

      const result = await service.getCostEfficiency(testUserId);

      expect(result.efficiencyRatio).toBe(0);
    });
  });
});

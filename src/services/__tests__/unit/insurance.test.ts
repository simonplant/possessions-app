/**
 * InsuranceService unit tests
 * TEST-008: Add tests for InsuranceService
 */

import { InsuranceService } from '@/services/insurance';

// Mock returning function - shared across chains
const mockReturning = jest.fn();
// Mock set function - shared to track calls across update chains
const mockSet = jest.fn();

// Create a chainable mock object that supports .returning() at any point
const createChainableMock = () => {
  const chainable: Record<string, jest.Mock> = {
    returning: mockReturning,
  };
  // Each method returns the chainable object to support any order of chaining
  chainable.where = jest.fn().mockReturnValue(chainable);
  chainable.set = mockSet.mockReturnValue(chainable);
  return chainable;
};

// Mock the database with proper chaining support
const mockDb = {
  insert: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: mockReturning,
  update: jest.fn().mockImplementation(() => createChainableMock()),
  delete: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  query: {
    insurancePolicies: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    itemInsurance: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    items: {
      findMany: jest.fn(),
    },
  },
};

describe('InsuranceService', () => {
  let service: InsuranceService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSet.mockClear();
    mockReturning.mockClear();
    service = new InsuranceService(mockDb as never);
  });

  // ========================================
  // Policy CRUD Operations
  // ========================================

  describe('createPolicy', () => {
    it('creates a new insurance policy with all fields', async () => {
      const mockPolicy = {
        id: 'policy-1',
        userId: 'user-1',
        name: 'Home Insurance',
        provider: 'State Farm',
        policyNumber: 'SF-12345',
        coverageAmount: '500000',
        deductible: '1000',
        premiumMonthly: '150',
        startDate: '2024-01-01',
        renewalDate: '2025-01-01',
        notes: 'Primary home coverage',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockReturning.mockResolvedValue([mockPolicy]);

      const result = await service.createPolicy('user-1', {
        name: 'Home Insurance',
        provider: 'State Farm',
        policyNumber: 'SF-12345',
        coverageAmount: 500000,
        deductible: 1000,
        premiumMonthly: 150,
        startDate: '2024-01-01',
        renewalDate: '2025-01-01',
        notes: 'Primary home coverage',
      });

      expect(result).toEqual(mockPolicy);
      expect(mockDb.insert).toHaveBeenCalled();
      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          name: 'Home Insurance',
          provider: 'State Farm',
          policyNumber: 'SF-12345',
          coverageAmount: '500000',
          deductible: '1000',
          premiumMonthly: '150',
        })
      );
    });

    it('creates a policy with only required fields', async () => {
      const mockPolicy = {
        id: 'policy-2',
        userId: 'user-1',
        name: 'Basic Policy',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockReturning.mockResolvedValue([mockPolicy]);

      const result = await service.createPolicy('user-1', {
        name: 'Basic Policy',
      });

      expect(result).toEqual(mockPolicy);
      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          name: 'Basic Policy',
        })
      );
    });

    it('converts numeric values to strings for storage', async () => {
      const mockPolicy = { id: 'policy-3' };
      mockReturning.mockResolvedValue([mockPolicy]);

      await service.createPolicy('user-1', {
        name: 'Test Policy',
        coverageAmount: 250000,
        deductible: 500,
        premiumMonthly: 75.5,
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          coverageAmount: '250000',
          deductible: '500',
          premiumMonthly: '75.5',
        })
      );
    });
  });

  describe('getUserPolicies', () => {
    it('returns all policies for a user', async () => {
      const mockPolicies = [
        { id: 'policy-1', name: 'Home Insurance', userId: 'user-1' },
        { id: 'policy-2', name: 'Auto Insurance', userId: 'user-1' },
      ];

      mockDb.query.insurancePolicies.findMany.mockResolvedValue(mockPolicies);

      const result = await service.getUserPolicies('user-1');

      expect(result).toEqual(mockPolicies);
      expect(mockDb.query.insurancePolicies.findMany).toHaveBeenCalled();
    });

    it('returns empty array when user has no policies', async () => {
      mockDb.query.insurancePolicies.findMany.mockResolvedValue([]);

      const result = await service.getUserPolicies('user-1');

      expect(result).toEqual([]);
    });
  });

  describe('getPolicy', () => {
    it('returns a policy with covered items', async () => {
      const mockPolicy = {
        id: 'policy-1',
        userId: 'user-1',
        name: 'Home Insurance',
        itemInsurance: [
          {
            id: 'ii-1',
            itemId: 'item-1',
            policyId: 'policy-1',
            coveredValue: '1000',
            item: { id: 'item-1', name: 'Laptop' },
          },
        ],
      };

      mockDb.query.insurancePolicies.findFirst.mockResolvedValue(mockPolicy);

      const result = await service.getPolicy('policy-1', 'user-1');

      expect(result).toEqual({
        ...mockPolicy,
        coveredItems: [
          {
            itemInsurance: mockPolicy.itemInsurance[0],
            item: { id: 'item-1', name: 'Laptop' },
          },
        ],
      });
    });

    it('returns null when policy not found', async () => {
      mockDb.query.insurancePolicies.findFirst.mockResolvedValue(null);

      const result = await service.getPolicy('non-existent', 'user-1');

      expect(result).toBeNull();
    });

    it('returns policy with empty coveredItems when no items linked', async () => {
      const mockPolicy = {
        id: 'policy-1',
        userId: 'user-1',
        name: 'Empty Policy',
        itemInsurance: [],
      };

      mockDb.query.insurancePolicies.findFirst.mockResolvedValue(mockPolicy);

      const result = await service.getPolicy('policy-1', 'user-1');

      expect(result?.coveredItems).toEqual([]);
    });

    it('handles policy with undefined itemInsurance', async () => {
      const mockPolicy = {
        id: 'policy-1',
        userId: 'user-1',
        name: 'Policy',
        itemInsurance: undefined,
      };

      mockDb.query.insurancePolicies.findFirst.mockResolvedValue(mockPolicy);

      const result = await service.getPolicy('policy-1', 'user-1');

      expect(result?.coveredItems).toEqual([]);
    });
  });

  describe('updatePolicy', () => {
    it('updates policy fields', async () => {
      const mockUpdated = {
        id: 'policy-1',
        name: 'Updated Home Insurance',
        provider: 'Allstate',
        coverageAmount: '600000',
        updatedAt: new Date(),
      };

      mockReturning.mockResolvedValue([mockUpdated]);

      const result = await service.updatePolicy('policy-1', 'user-1', {
        name: 'Updated Home Insurance',
        provider: 'Allstate',
        coverageAmount: 600000,
      });

      expect(result).toEqual(mockUpdated);
      expect(mockDb.update).toHaveBeenCalled();
      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Updated Home Insurance',
          provider: 'Allstate',
          coverageAmount: '600000',
        })
      );
    });

    it('returns null when policy not found or not owned', async () => {
      mockReturning.mockResolvedValue([]);

      const result = await service.updatePolicy('non-existent', 'user-1', {
        name: 'Updated',
      });

      expect(result).toBeNull();
    });

    it('updates renewalDate for policy expiration handling', async () => {
      const mockUpdated = {
        id: 'policy-1',
        renewalDate: '2026-01-01',
        updatedAt: new Date(),
      };

      mockReturning.mockResolvedValue([mockUpdated]);

      const result = await service.updatePolicy('policy-1', 'user-1', {
        renewalDate: '2026-01-01',
      });

      expect(result).toEqual(mockUpdated);
      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({
          renewalDate: '2026-01-01',
        })
      );
    });

    it('sets updatedAt timestamp on update', async () => {
      mockReturning.mockResolvedValue([{ id: 'policy-1' }]);

      await service.updatePolicy('policy-1', 'user-1', {
        name: 'Test',
      });

      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({
          updatedAt: expect.any(Date),
        })
      );
    });
  });

  describe('deletePolicy', () => {
    it('deletes a policy and returns true', async () => {
      mockDb.where.mockResolvedValue({ rowCount: 1 });

      const result = await service.deletePolicy('policy-1', 'user-1');

      expect(result).toBe(true);
      expect(mockDb.delete).toHaveBeenCalled();
    });

    it('returns true even if policy does not exist', async () => {
      mockDb.where.mockResolvedValue({ rowCount: 0 });

      const result = await service.deletePolicy('non-existent', 'user-1');

      expect(result).toBe(true);
    });
  });

  // ========================================
  // Item-Policy Assignment
  // ========================================

  describe('assignItemToPolicy', () => {
    it('creates new assignment when item not already assigned', async () => {
      const mockAssignment = {
        id: 'ii-1',
        itemId: 'item-1',
        policyId: 'policy-1',
        coveredValue: '5000',
        riderRequired: true,
        notes: 'High-value item',
      };

      mockDb.query.itemInsurance.findFirst.mockResolvedValue(null);
      mockReturning.mockResolvedValue([mockAssignment]);

      const result = await service.assignItemToPolicy({
        itemId: 'item-1',
        policyId: 'policy-1',
        coveredValue: 5000,
        riderRequired: true,
        notes: 'High-value item',
      });

      expect(result).toEqual(mockAssignment);
      expect(mockDb.insert).toHaveBeenCalled();
      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: 'item-1',
          policyId: 'policy-1',
          coveredValue: '5000',
          riderRequired: true,
          notes: 'High-value item',
        })
      );
    });

    it('updates existing assignment when item already assigned', async () => {
      const existingAssignment = {
        id: 'ii-1',
        itemId: 'item-1',
        policyId: 'policy-1',
        coveredValue: '1000',
      };

      const updatedAssignment = {
        id: 'ii-1',
        itemId: 'item-1',
        policyId: 'policy-1',
        coveredValue: '5000',
        riderRequired: false,
      };

      mockDb.query.itemInsurance.findFirst.mockResolvedValue(existingAssignment);
      mockReturning.mockResolvedValue([updatedAssignment]);

      const result = await service.assignItemToPolicy({
        itemId: 'item-1',
        policyId: 'policy-1',
        coveredValue: 5000,
        riderRequired: false,
      });

      expect(result).toEqual(updatedAssignment);
      expect(mockDb.update).toHaveBeenCalled();
      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({
          coveredValue: '5000',
          riderRequired: false,
        })
      );
    });

    it('creates assignment without optional fields', async () => {
      const mockAssignment = {
        id: 'ii-2',
        itemId: 'item-2',
        policyId: 'policy-1',
      };

      mockDb.query.itemInsurance.findFirst.mockResolvedValue(null);
      mockReturning.mockResolvedValue([mockAssignment]);

      const result = await service.assignItemToPolicy({
        itemId: 'item-2',
        policyId: 'policy-1',
      });

      expect(result).toEqual(mockAssignment);
    });
  });

  describe('deleteItemFromPolicy', () => {
    it('removes item from policy and returns true', async () => {
      mockDb.where.mockResolvedValue({ rowCount: 1 });

      const result = await service.deleteItemFromPolicy('item-1', 'policy-1');

      expect(result).toBe(true);
      expect(mockDb.delete).toHaveBeenCalled();
    });

    it('returns true even if assignment does not exist', async () => {
      mockDb.where.mockResolvedValue({ rowCount: 0 });

      const result = await service.deleteItemFromPolicy('item-1', 'policy-1');

      expect(result).toBe(true);
    });
  });

  describe('getItemPolicies', () => {
    it('returns all policies covering an item', async () => {
      const mockCoverages = [
        {
          id: 'ii-1',
          itemId: 'item-1',
          policyId: 'policy-1',
          coveredValue: '5000',
          policy: { id: 'policy-1', name: 'Home Insurance' },
        },
        {
          id: 'ii-2',
          itemId: 'item-1',
          policyId: 'policy-2',
          coveredValue: '5000',
          policy: { id: 'policy-2', name: 'Renters Insurance' },
        },
      ];

      mockDb.query.itemInsurance.findMany.mockResolvedValue(mockCoverages);

      const result = await service.getItemPolicies('item-1');

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        policy: { id: 'policy-1', name: 'Home Insurance' },
        coverage: mockCoverages[0],
      });
      expect(result[1]).toEqual({
        policy: { id: 'policy-2', name: 'Renters Insurance' },
        coverage: mockCoverages[1],
      });
    });

    it('returns empty array when item has no policies', async () => {
      mockDb.query.itemInsurance.findMany.mockResolvedValue([]);

      const result = await service.getItemPolicies('item-1');

      expect(result).toEqual([]);
    });
  });

  // ========================================
  // Coverage Analysis
  // ========================================

  describe('getCoverageGaps', () => {
    it('returns items without insurance coverage above min value', async () => {
      const mockItems = [
        { id: 'item-1', name: 'Expensive Item', currentValue: '500', insurance: [] },
        { id: 'item-2', name: 'Cheap Item', currentValue: '50', insurance: [] },
        { id: 'item-3', name: 'Covered Item', currentValue: '1000', insurance: [{ id: 'ii-1' }] },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.getCoverageGaps('user-1', { minValue: 100 });

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('item-1');
    });

    it('uses default minValue of 100', async () => {
      const mockItems = [
        { id: 'item-1', currentValue: '150', insurance: [] },
        { id: 'item-2', currentValue: '50', insurance: [] },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.getCoverageGaps('user-1');

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('item-1');
    });

    it('handles items with only value field (no currentValue)', async () => {
      const mockItems = [
        { id: 'item-1', value: '200', currentValue: null, insurance: [] },
        { id: 'item-2', value: '50', currentValue: null, insurance: [] },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.getCoverageGaps('user-1', { minValue: 100 });

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('item-1');
    });

    it('returns empty array when all items are covered', async () => {
      const mockItems = [
        { id: 'item-1', currentValue: '500', insurance: [{ id: 'ii-1' }] },
        { id: 'item-2', currentValue: '1000', insurance: [{ id: 'ii-2' }] },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.getCoverageGaps('user-1', { minValue: 100 });

      expect(result).toEqual([]);
    });

    it('treats items with no value as 0', async () => {
      const mockItems = [
        { id: 'item-1', currentValue: null, value: null, insurance: [] },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.getCoverageGaps('user-1', { minValue: 100 });

      expect(result).toEqual([]);
    });
  });

  describe('calculateReplacementCost', () => {
    it('calculates total, covered, and uncovered values', async () => {
      const mockItems = [
        {
          id: 'item-1',
          currentValue: '1000',
          currentBuilding: { name: 'Home' },
          insurance: [{ coveredValue: '1000' }],
        },
        {
          id: 'item-2',
          currentValue: '500',
          currentBuilding: { name: 'Home' },
          insurance: [],
        },
        {
          id: 'item-3',
          currentValue: '250',
          currentBuilding: { name: 'Office' },
          insurance: [{ coveredValue: '250' }],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.calculateReplacementCost('user-1');

      expect(result.total).toBe(1750);
      expect(result.covered).toBe(1250);
      expect(result.uncovered).toBe(500);
      expect(result.coveragePercent).toBe(71);
    });

    it('groups values by building', async () => {
      const mockItems = [
        {
          id: 'item-1',
          currentValue: '1000',
          currentBuilding: { name: 'Home' },
          insurance: [{ coveredValue: '1000' }],
        },
        {
          id: 'item-2',
          currentValue: '500',
          currentBuilding: { name: 'Office' },
          insurance: [],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.calculateReplacementCost('user-1');

      expect(result.byBuilding['Home']).toEqual({ total: 1000, covered: 1000 });
      expect(result.byBuilding['Office']).toEqual({ total: 500, covered: 0 });
    });

    it('handles items without building', async () => {
      const mockItems = [
        {
          id: 'item-1',
          currentValue: '1000',
          currentBuilding: null,
          insurance: [],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.calculateReplacementCost('user-1');

      expect(result.byBuilding['No Building']).toEqual({ total: 1000, covered: 0 });
    });

    it('returns 0 coverage percent when no items', async () => {
      mockDb.query.items.findMany.mockResolvedValue([]);

      const result = await service.calculateReplacementCost('user-1');

      expect(result.total).toBe(0);
      expect(result.covered).toBe(0);
      expect(result.uncovered).toBe(0);
      expect(result.coveragePercent).toBe(0);
    });

    it('uses item value when insurance has no coveredValue', async () => {
      const mockItems = [
        {
          id: 'item-1',
          currentValue: '1000',
          currentBuilding: { name: 'Home' },
          insurance: [{ coveredValue: null }],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.calculateReplacementCost('user-1');

      expect(result.covered).toBe(1000);
    });

    it('sums coverage from multiple policies on same item', async () => {
      const mockItems = [
        {
          id: 'item-1',
          currentValue: '5000',
          currentBuilding: { name: 'Home' },
          insurance: [{ coveredValue: '2500' }, { coveredValue: '2500' }],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.calculateReplacementCost('user-1');

      expect(result.covered).toBe(5000);
    });

    it('rounds values to 2 decimal places', async () => {
      const mockItems = [
        {
          id: 'item-1',
          currentValue: '100.335',
          currentBuilding: { name: 'Home' },
          insurance: [{ coveredValue: '50.775' }],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.calculateReplacementCost('user-1');

      expect(result.total).toBe(100.34);
      expect(result.covered).toBe(50.78);
      expect(result.uncovered).toBe(49.56);
    });
  });

  // ========================================
  // Report Generation
  // ========================================

  describe('generateInventoryReport', () => {
    const mockItemsData = [
      {
        id: 'item-1',
        name: 'Laptop',
        description: 'MacBook Pro',
        category: 'Electronics',
        currentValue: '2000',
        purchaseDate: '2023-01-15',
        purchasePrice: '2500',
        aiExtractedData: { condition: 'Good', serialNumber: 'ABC123' },
        images: ['https://example.com/laptop.jpg'],
        currentBuildingId: 'building-1',
        currentBuilding: { name: 'Home' },
        currentLocation: { name: 'Office' },
        currentContainer: { name: 'Desk Drawer' },
        insurance: [{ id: 'ii-1', policyId: 'policy-1' }],
      },
      {
        id: 'item-2',
        name: 'Camera',
        description: 'Sony A7',
        category: 'Electronics',
        currentValue: '1500',
        purchaseDate: null,
        purchasePrice: null,
        aiExtractedData: null,
        images: [],
        currentBuildingId: 'building-1',
        currentBuilding: { name: 'Home' },
        currentLocation: null,
        currentContainer: null,
        insurance: [],
      },
    ];

    it('generates report with all items', async () => {
      mockDb.query.items.findMany.mockResolvedValue(mockItemsData);

      const result = await service.generateInventoryReport('user-1');

      expect(result.totalItems).toBe(2);
      expect(result.totalValue).toBe(3500);
      expect(result.generatedAt).toBeDefined();
      expect(result.items).toHaveLength(2);
    });

    it('formats item data correctly', async () => {
      mockDb.query.items.findMany.mockResolvedValue(mockItemsData);

      const result = await service.generateInventoryReport('user-1');

      const laptopItem = result.items.find((i) => i.name === 'Laptop');
      expect(laptopItem).toEqual({
        name: 'Laptop',
        description: 'MacBook Pro',
        category: 'Electronics',
        value: 2000,
        purchaseDate: '2023-01-15',
        purchasePrice: 2500,
        condition: 'Good',
        location: 'Home > Office > Desk Drawer',
        images: ['https://example.com/laptop.jpg'],
        serialNumber: 'ABC123',
        insuranceStatus: 'covered',
      });
    });

    it('sets insurance status correctly', async () => {
      mockDb.query.items.findMany.mockResolvedValue(mockItemsData);

      const result = await service.generateInventoryReport('user-1');

      const laptopItem = result.items.find((i) => i.name === 'Laptop');
      const cameraItem = result.items.find((i) => i.name === 'Camera');

      expect(laptopItem?.insuranceStatus).toBe('covered');
      expect(cameraItem?.insuranceStatus).toBe('uncovered');
    });

    it('generates category summary', async () => {
      mockDb.query.items.findMany.mockResolvedValue(mockItemsData);

      const result = await service.generateInventoryReport('user-1');

      expect(result.summary.byCategory['Electronics']).toEqual({
        count: 2,
        value: 3500,
      });
    });

    it('generates location summary', async () => {
      mockDb.query.items.findMany.mockResolvedValue(mockItemsData);

      const result = await service.generateInventoryReport('user-1');

      expect(result.summary.byLocation['Home > Office > Desk Drawer']).toEqual({
        count: 1,
        value: 2000,
      });
      expect(result.summary.byLocation['Home']).toEqual({
        count: 1,
        value: 1500,
      });
    });

    it('filters by buildingId', async () => {
      mockDb.query.items.findMany.mockResolvedValue(mockItemsData);

      const result = await service.generateInventoryReport('user-1', {
        buildingId: 'building-1',
      });

      expect(result.totalItems).toBe(2);
    });

    it('filters by buildingId excludes non-matching', async () => {
      mockDb.query.items.findMany.mockResolvedValue(mockItemsData);

      const result = await service.generateInventoryReport('user-1', {
        buildingId: 'building-other',
      });

      expect(result.totalItems).toBe(0);
    });

    it('filters by category', async () => {
      const mixedItems = [
        ...mockItemsData,
        {
          id: 'item-3',
          name: 'Couch',
          category: 'Furniture',
          currentValue: '800',
          currentBuilding: { name: 'Home' },
          insurance: [],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mixedItems);

      const result = await service.generateInventoryReport('user-1', {
        categoryFilter: 'Electronics',
      });

      expect(result.totalItems).toBe(2);
      expect(result.items.every((i) => i.category === 'Electronics')).toBe(true);
    });

    it('filters by minValue', async () => {
      mockDb.query.items.findMany.mockResolvedValue(mockItemsData);

      const result = await service.generateInventoryReport('user-1', {
        minValue: 1800,
      });

      expect(result.totalItems).toBe(1);
      expect(result.items[0].name).toBe('Laptop');
    });

    it('filters by policyId', async () => {
      mockDb.query.items.findMany.mockResolvedValue(mockItemsData);

      const result = await service.generateInventoryReport('user-1', {
        policyId: 'policy-1',
      });

      expect(result.totalItems).toBe(1);
      expect(result.items[0].name).toBe('Laptop');
    });

    it('handles items without location info', async () => {
      const itemWithoutLocation = [
        {
          id: 'item-1',
          name: 'Lost Item',
          currentValue: '100',
          currentBuilding: null,
          currentLocation: null,
          currentContainer: null,
          insurance: [],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(itemWithoutLocation);

      const result = await service.generateInventoryReport('user-1');

      expect(result.items[0].location).toBe('Unknown');
    });

    it('handles items without aiExtractedData', async () => {
      const itemWithoutAiData = [
        {
          id: 'item-1',
          name: 'Basic Item',
          currentValue: '100',
          aiExtractedData: null,
          currentBuilding: { name: 'Home' },
          insurance: [],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(itemWithoutAiData);

      const result = await service.generateInventoryReport('user-1');

      expect(result.items[0].condition).toBeNull();
      expect(result.items[0].serialNumber).toBeNull();
    });

    it('handles uncategorized items', async () => {
      const uncategorizedItem = [
        {
          id: 'item-1',
          name: 'Mystery Item',
          category: null,
          currentValue: '100',
          currentBuilding: { name: 'Home' },
          insurance: [],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(uncategorizedItem);

      const result = await service.generateInventoryReport('user-1');

      expect(result.summary.byCategory['Uncategorized']).toEqual({
        count: 1,
        value: 100,
      });
    });

    it('combines multiple filters', async () => {
      const items = [
        {
          id: 'item-1',
          name: 'Expensive Electronics',
          category: 'Electronics',
          currentValue: '5000',
          currentBuildingId: 'building-1',
          currentBuilding: { name: 'Home' },
          insurance: [{ policyId: 'policy-1' }],
        },
        {
          id: 'item-2',
          name: 'Cheap Electronics',
          category: 'Electronics',
          currentValue: '50',
          currentBuildingId: 'building-1',
          currentBuilding: { name: 'Home' },
          insurance: [],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(items);

      const result = await service.generateInventoryReport('user-1', {
        buildingId: 'building-1',
        categoryFilter: 'Electronics',
        minValue: 100,
        policyId: 'policy-1',
      });

      expect(result.totalItems).toBe(1);
      expect(result.items[0].name).toBe('Expensive Electronics');
    });

    it('rounds totalValue to 2 decimal places', async () => {
      const items = [
        {
          id: 'item-1',
          name: 'Item 1',
          currentValue: '100.333',
          currentBuilding: { name: 'Home' },
          insurance: [],
        },
        {
          id: 'item-2',
          name: 'Item 2',
          currentValue: '100.339',
          currentBuilding: { name: 'Home' },
          insurance: [],
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(items);

      const result = await service.generateInventoryReport('user-1');

      expect(result.totalValue).toBe(200.67);
    });
  });

  // ========================================
  // Policy Expiration Handling
  // ========================================

  describe('Policy Expiration Handling', () => {
    it('stores renewalDate for tracking expiration', async () => {
      const mockPolicy = {
        id: 'policy-1',
        renewalDate: '2025-06-01',
      };

      mockReturning.mockResolvedValue([mockPolicy]);

      await service.createPolicy('user-1', {
        name: 'Expiring Policy',
        renewalDate: '2025-06-01',
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          renewalDate: '2025-06-01',
        })
      );
    });

    it('returns renewalDate in getUserPolicies for expiration checks', async () => {
      const mockPolicies = [
        { id: 'policy-1', name: 'Policy 1', renewalDate: '2025-01-01' },
        { id: 'policy-2', name: 'Policy 2', renewalDate: '2025-06-01' },
      ];

      mockDb.query.insurancePolicies.findMany.mockResolvedValue(mockPolicies);

      const result = await service.getUserPolicies('user-1');

      expect(result[0].renewalDate).toBe('2025-01-01');
      expect(result[1].renewalDate).toBe('2025-06-01');
    });

    it('allows updating renewalDate to extend policy', async () => {
      const mockUpdated = {
        id: 'policy-1',
        renewalDate: '2026-01-01',
      };

      mockReturning.mockResolvedValue([mockUpdated]);

      const result = await service.updatePolicy('policy-1', 'user-1', {
        renewalDate: '2026-01-01',
      });

      expect(result?.renewalDate).toBe('2026-01-01');
    });

    it('returns startDate and renewalDate in getPolicy', async () => {
      const mockPolicy = {
        id: 'policy-1',
        startDate: '2024-01-01',
        renewalDate: '2025-01-01',
        itemInsurance: [],
      };

      mockDb.query.insurancePolicies.findFirst.mockResolvedValue(mockPolicy);

      const result = await service.getPolicy('policy-1', 'user-1');

      expect(result?.startDate).toBe('2024-01-01');
      expect(result?.renewalDate).toBe('2025-01-01');
    });
  });
});

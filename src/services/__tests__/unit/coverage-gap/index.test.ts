/**
 * CoverageGapService Tests
 * H3-001: Coverage gap check - Flag items missing documentation
 */
import { CoverageGapService, GapRiskLevel, MissingDocType } from '@/services/coverage-gap';
import { DocumentType } from '@/db/schema/documents';

// Mock database
const mockDb = {
  query: {
    items: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    pendingActions: {
      findFirst: jest.fn(),
    },
  },
};

describe('CoverageGapService', () => {
  let service: CoverageGapService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new CoverageGapService(mockDb as any);
  });

  describe('getCoverageGaps', () => {
    it('identifies high-value items above threshold', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'MacBook Pro',
          value: '2000',
          currentValue: null,
          state: 'ACTIVE',
          category: 'Electronics',
          images: [],
          aiExtractedData: null,
          currentLocation: { name: 'Home' },
          currentArea: { name: 'Office' },
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
        {
          id: 'item-2',
          userId: 'user-1',
          name: 'Pencil',
          value: '5',
          currentValue: null,
          state: 'ACTIVE',
          category: 'Office',
          images: ['photo.jpg'],
          aiExtractedData: null,
          currentLocation: { name: 'Home' },
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [{ documentType: DocumentType.RECEIPT }],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1', { threshold: 100 });

      // Should only include the MacBook, not the pencil
      expect(report.summary.totalHighValueItems).toBe(1);
      expect(report.gaps).toHaveLength(1);
      expect(report.gaps[0].itemName).toBe('MacBook Pro');
    });

    it('detects missing receipt documentation', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Camera',
          value: '1500',
          currentValue: null,
          state: 'ACTIVE',
          category: 'Electronics',
          images: ['photo.jpg'],
          aiExtractedData: { serialNumber: 'ABC123' },
          currentLocation: { name: 'Home' },
          currentArea: null,
          currentContainer: null,
          insurance: [{ id: 'insurance-1' }],
          documents: [], // No receipt
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.gaps[0].hasReceipt).toBe(false);
      expect(report.gaps[0].missingDocuments).toContain(MissingDocType.RECEIPT);
      expect(report.summary.itemsNeedingReceipts).toBe(1);
    });

    it('detects missing photo documentation', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Camera',
          value: '1500',
          currentValue: null,
          state: 'ACTIVE',
          category: 'Electronics',
          images: [], // No photos
          aiExtractedData: { serialNumber: 'ABC123' },
          currentLocation: { name: 'Home' },
          currentArea: null,
          currentContainer: null,
          insurance: [{ id: 'insurance-1' }],
          documents: [{ documentType: DocumentType.RECEIPT }],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.gaps[0].hasPhoto).toBe(false);
      expect(report.gaps[0].missingDocuments).toContain(MissingDocType.PHOTO);
      expect(report.summary.itemsNeedingPhotos).toBe(1);
    });

    it('detects missing serial number', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Camera',
          value: '1500',
          currentValue: null,
          state: 'ACTIVE',
          category: 'Electronics',
          images: ['photo.jpg'],
          aiExtractedData: null, // No serial number
          currentLocation: { name: 'Home' },
          currentArea: null,
          currentContainer: null,
          insurance: [{ id: 'insurance-1' }],
          documents: [{ documentType: DocumentType.RECEIPT }],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.gaps[0].hasSerialNumber).toBe(false);
      expect(report.gaps[0].missingDocuments).toContain(MissingDocType.SERIAL_NUMBER);
      expect(report.summary.itemsNeedingSerialNumbers).toBe(1);
    });

    it('detects missing insurance coverage', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Camera',
          value: '1500',
          currentValue: null,
          state: 'ACTIVE',
          category: 'Electronics',
          images: ['photo.jpg'],
          aiExtractedData: { serialNumber: 'ABC123' },
          currentLocation: { name: 'Home' },
          currentArea: null,
          currentContainer: null,
          insurance: [], // No insurance
          documents: [{ documentType: DocumentType.RECEIPT }],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.gaps[0].hasInsurance).toBe(false);
      expect(report.gaps[0].missingDocuments).toContain(MissingDocType.INSURANCE);
      expect(report.summary.itemsNeedingInsurance).toBe(1);
    });

    it('calculates risk level based on exposed value', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-critical',
          userId: 'user-1',
          name: 'Watch',
          value: '6000', // > $5000 = critical
          currentValue: null,
          state: 'ACTIVE',
          category: 'Jewelry',
          images: [],
          aiExtractedData: null,
          currentLocation: { name: 'Home' },
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
        {
          id: 'item-high',
          userId: 'user-1',
          name: 'Camera',
          value: '2000', // $1000-$5000 = high
          currentValue: null,
          state: 'ACTIVE',
          category: 'Electronics',
          images: [],
          aiExtractedData: null,
          currentLocation: { name: 'Home' },
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
        {
          id: 'item-medium',
          userId: 'user-1',
          name: 'Monitor',
          value: '800', // $500-$1000 = medium
          currentValue: null,
          state: 'ACTIVE',
          category: 'Electronics',
          images: [],
          aiExtractedData: null,
          currentLocation: { name: 'Home' },
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      const criticalGap = report.gaps.find((g) => g.itemId === 'item-critical');
      const highGap = report.gaps.find((g) => g.itemId === 'item-high');
      const mediumGap = report.gaps.find((g) => g.itemId === 'item-medium');

      expect(criticalGap?.riskLevel).toBe(GapRiskLevel.CRITICAL);
      expect(highGap?.riskLevel).toBe(GapRiskLevel.HIGH);
      expect(mediumGap?.riskLevel).toBe(GapRiskLevel.MEDIUM);
    });

    it('calculates total exposure correctly', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Item 1',
          value: '1000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [], // No receipt = full value at risk
          lastVerifiedAt: null,
        },
        {
          id: 'item-2',
          userId: 'user-1',
          name: 'Item 2',
          value: '2000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [{ documentType: DocumentType.RECEIPT }], // Has receipt = 0 risk
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      // Only item-1 without receipt contributes to exposure
      expect(report.summary.totalExposure).toBe(1000);
    });

    it('filters out items in terminal states', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-active',
          userId: 'user-1',
          name: 'Active Item',
          value: '1000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
        {
          id: 'item-sold',
          userId: 'user-1',
          name: 'Sold Item',
          value: '1000',
          currentValue: null,
          state: 'SOLD', // Terminal state
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.gaps).toHaveLength(1);
      expect(report.gaps[0].itemName).toBe('Active Item');
    });

    it('sorts gaps by risk value descending', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-low',
          userId: 'user-1',
          name: 'Low Value',
          value: '600',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
        {
          id: 'item-high',
          userId: 'user-1',
          name: 'High Value',
          value: '5000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.gaps[0].itemName).toBe('High Value');
      expect(report.gaps[1].itemName).toBe('Low Value');
    });

    it('calculates gap closure rate correctly', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-complete',
          userId: 'user-1',
          name: 'Complete Item',
          value: '1000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: ['photo.jpg'],
          aiExtractedData: { serialNumber: 'ABC123' },
          purchaseDate: '2025-01-01', // Has purchase date for full premium docs
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [{ documentType: DocumentType.RECEIPT }],
          lastVerifiedAt: null,
        },
        {
          id: 'item-incomplete',
          userId: 'user-1',
          name: 'Incomplete Item',
          value: '1000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          purchaseDate: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      // 1 of 2 items has all premium docs = 50%
      expect(report.summary.gapClosureRate).toBe(50);
    });

    it('uses currentValue over value when available', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Item',
          value: '1000', // Purchase price
          currentValue: '800', // Current/depreciated value
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.gaps[0].currentValue).toBe(800);
    });
  });

  describe('getItemGapDetails', () => {
    it('returns null for non-existent item', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      const result = await service.getItemGapDetails('nonexistent', 'user-1');

      expect(result.item).toBeNull();
      expect(result.quickActions).toHaveLength(0);
    });

    it('returns quick actions for missing documentation', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'Camera',
        value: '1500',
        currentValue: null,
        state: 'ACTIVE',
        category: 'Electronics',
        images: [], // No photo
        aiExtractedData: null, // No serial
        purchaseDate: null, // No purchase date
        currentLocation: { name: 'Home' },
        currentArea: null,
        currentContainer: null,
        insurance: [], // No insurance
        documents: [], // No receipt
        lastVerifiedAt: null,
      });

      const result = await service.getItemGapDetails('item-1', 'user-1');

      expect(result.item).not.toBeNull();
      expect(result.quickActions).toHaveLength(5); // Receipt, photo, serial, purchaseDate, insurance

      const actionTypes = result.quickActions.map((a) => a.type);
      expect(actionTypes).toContain(MissingDocType.RECEIPT);
      expect(actionTypes).toContain(MissingDocType.PHOTO);
      expect(actionTypes).toContain(MissingDocType.SERIAL_NUMBER);
      expect(actionTypes).toContain(MissingDocType.PURCHASE_DATE);
      expect(actionTypes).toContain(MissingDocType.INSURANCE);
    });

    it('includes correct action URLs', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'Camera',
        value: '1500',
        currentValue: null,
        state: 'ACTIVE',
        category: 'Electronics',
        images: [],
        aiExtractedData: null,
        currentLocation: { name: 'Home' },
        currentArea: null,
        currentContainer: null,
        insurance: [],
        documents: [],
        lastVerifiedAt: null,
      });

      const result = await service.getItemGapDetails('item-1', 'user-1');

      const receiptAction = result.quickActions.find((a) => a.type === MissingDocType.RECEIPT);
      expect(receiptAction?.actionUrl).toContain('/items/item-1/documents/new');

      const photoAction = result.quickActions.find((a) => a.type === MissingDocType.PHOTO);
      expect(photoAction?.actionUrl).toContain('/items/item-1/edit#photos');
    });
  });

  describe('getRecentHighValueItemsWithoutDocs', () => {
    it('returns items created within specified days', async () => {
      const recentDate = new Date();
      recentDate.setDate(recentDate.getDate() - 3); // 3 days ago

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-recent',
          userId: 'user-1',
          name: 'Recent Item',
          value: '1000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          createdAt: recentDate,
          lastVerifiedAt: null,
        },
      ]);

      const result = await service.getRecentHighValueItemsWithoutDocs('user-1', { days: 7 });

      expect(result).toHaveLength(1);
      expect(result[0].itemName).toBe('Recent Item');
    });

    it('filters out items with complete documentation', async () => {
      const recentDate = new Date();

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-complete',
          userId: 'user-1',
          name: 'Complete Item',
          value: '1000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: ['photo.jpg'],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [{ documentType: DocumentType.RECEIPT }],
          createdAt: recentDate,
          lastVerifiedAt: null,
        },
      ]);

      const result = await service.getRecentHighValueItemsWithoutDocs('user-1');

      expect(result).toHaveLength(0);
    });
  });

  describe('exportReport', () => {
    beforeEach(() => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Test Item',
          value: '1000',
          currentValue: null,
          state: 'ACTIVE',
          category: 'Electronics',
          images: [],
          aiExtractedData: null,
          currentLocation: { name: 'Home' },
          currentArea: { name: 'Office' },
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);
    });

    it('exports as CSV with correct headers', async () => {
      const result = await service.exportReport('user-1', { format: 'csv' });

      expect(result.mimeType).toBe('text/csv');
      expect(result.filename).toMatch(/coverage-gaps-.*\.csv/);
      expect(result.data).toContain('Item Name');
      expect(result.data).toContain('Risk Level');
      expect(result.data).toContain('Test Item');
    });

    it('exports as JSON with full report structure', async () => {
      const result = await service.exportReport('user-1', { format: 'json' });

      expect(result.mimeType).toBe('application/json');
      expect(result.filename).toMatch(/coverage-gaps-.*\.json/);

      const parsed = JSON.parse(result.data);
      expect(parsed).toHaveProperty('generatedAt');
      expect(parsed).toHaveProperty('summary');
      expect(parsed).toHaveProperty('gaps');
    });

    it('escapes CSV special characters', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Item with "quotes" and, commas',
          value: '1000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: { name: 'Home' },
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      const result = await service.exportReport('user-1', { format: 'csv' });

      // Quotes should be escaped as ""
      expect(result.data).toContain('""quotes""');
    });
  });

  describe('risk level calculation', () => {
    it('returns CRITICAL for values over $5000', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Expensive Item',
          value: '5001',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');
      expect(report.gaps[0].riskLevel).toBe(GapRiskLevel.CRITICAL);
    });

    it('returns HIGH for values $1000-$5000', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Medium Item',
          value: '3000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');
      expect(report.gaps[0].riskLevel).toBe(GapRiskLevel.HIGH);
    });

    it('returns MEDIUM for values $500-$1000', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Lower Item',
          value: '750',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');
      expect(report.gaps[0].riskLevel).toBe(GapRiskLevel.MEDIUM);
    });

    it('returns LOW for values under $500', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Low Value Item',
          value: '300',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      // Use lower threshold to include this item
      const report = await service.getCoverageGaps('user-1', { threshold: 100 });
      expect(report.gaps[0].riskLevel).toBe(GapRiskLevel.LOW);
    });

    it('returns 0 risk value when receipt exists', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Item with Receipt',
          value: '5000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [], // Missing photo but has receipt
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: [],
          documents: [{ documentType: DocumentType.RECEIPT }],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.gaps[0].hasReceipt).toBe(true);
      expect(report.gaps[0].riskValue).toBe(0);
    });
  });

  describe('edge cases', () => {
    it('handles empty inventory', async () => {
      mockDb.query.items.findMany.mockResolvedValue([]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.summary.totalHighValueItems).toBe(0);
      expect(report.summary.itemsWithGaps).toBe(0);
      expect(report.summary.gapClosureRate).toBe(100);
      expect(report.gaps).toHaveLength(0);
    });

    it('handles null/undefined values gracefully', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Item',
          value: null,
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: null,
          aiExtractedData: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          insurance: null,
          documents: null,
          lastVerifiedAt: null,
        },
      ]);

      // Should not throw
      const report = await service.getCoverageGaps('user-1');

      // Item has 0 value, so won't be included as high-value
      expect(report.gaps).toHaveLength(0);
    });

    it('builds location string correctly with partial data', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Item',
          value: '1000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: [],
          aiExtractedData: null,
          currentLocation: { name: 'Home' },
          currentArea: null, // No area
          currentContainer: { name: 'Box 1' },
          insurance: [],
          documents: [],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.gaps[0].location).toBe('Home > Box 1');
    });

    it('handles items with all documentation (no gaps)', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'Complete Item',
          value: '1000',
          currentValue: null,
          state: 'ACTIVE',
          category: null,
          images: ['photo.jpg'],
          aiExtractedData: { serialNumber: 'ABC123' },
          purchaseDate: '2025-01-01', // Has purchase date
          currentLocation: { name: 'Home' },
          currentArea: null,
          currentContainer: null,
          insurance: [{ id: 'ins-1' }],
          documents: [{ documentType: DocumentType.RECEIPT }],
          lastVerifiedAt: null,
        },
      ]);

      const report = await service.getCoverageGaps('user-1');

      // Item has all docs, should not appear in gaps
      expect(report.gaps).toHaveLength(0);
      expect(report.summary.gapClosureRate).toBe(100);
    });
  });

  describe('state transitions', () => {
    it('includes ACTIVE items', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        createTestItem('item-1', 'ACTIVE'),
      ]);

      const report = await service.getCoverageGaps('user-1');
      expect(report.gaps).toHaveLength(1);
    });

    it('includes STORED items', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        createTestItem('item-1', 'STORED'),
      ]);

      const report = await service.getCoverageGaps('user-1');
      expect(report.gaps).toHaveLength(1);
    });

    it('includes PACKED items', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        createTestItem('item-1', 'PACKED'),
      ]);

      const report = await service.getCoverageGaps('user-1');
      expect(report.gaps).toHaveLength(1);
    });

    it('excludes SOLD items', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        createTestItem('item-1', 'SOLD'),
      ]);

      const report = await service.getCoverageGaps('user-1');
      expect(report.gaps).toHaveLength(0);
    });

    it('excludes DONATED items', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        createTestItem('item-1', 'DONATED'),
      ]);

      const report = await service.getCoverageGaps('user-1');
      expect(report.gaps).toHaveLength(0);
    });

    it('excludes DISPOSED items', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        createTestItem('item-1', 'DISPOSED'),
      ]);

      const report = await service.getCoverageGaps('user-1');
      expect(report.gaps).toHaveLength(0);
    });
  });
});

// Helper function to create test items
function createTestItem(id: string, state: string) {
  return {
    id,
    userId: 'user-1',
    name: `Item ${id}`,
    value: '1000',
    currentValue: null,
    state,
    category: null,
    images: [],
    aiExtractedData: null,
    currentLocation: null,
    currentArea: null,
    currentContainer: null,
    insurance: [],
    documents: [],
    lastVerifiedAt: null,
  };
}

/**
 * CoverageGapService Tests
 * AI-REC-002: AI insurance gap detection - Flag high-value items lacking documentation
 */
import {
  CoverageGapService,
  GapRiskLevel,
  MissingDocType,
  DocLevel,
} from '@/services/coverage-gap';
import { DocumentType } from '@/db/schema';

// Mock database
const mockDb = {
  query: {
    items: {
      findMany: jest.fn(),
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
    it('uses default threshold of $500 when not specified', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        createMockItem({ value: '600', state: 'ACTIVE' }),
        createMockItem({ value: '300', state: 'ACTIVE' }), // Below threshold
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.threshold).toBe(500);
      expect(report.summary.totalHighValueItems).toBe(1);
    });

    it('respects custom threshold parameter', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        createMockItem({ value: '1200', state: 'ACTIVE' }),
        createMockItem({ value: '1000', state: 'ACTIVE' }), // Exactly at threshold
        createMockItem({ value: '500', state: 'ACTIVE' }), // Below custom threshold
      ]);

      const report = await service.getCoverageGaps('user-1', { threshold: 1000 });

      expect(report.threshold).toBe(1000);
      expect(report.summary.totalHighValueItems).toBe(2); // $1200 and $1000 items
    });

    it('only considers items in active states (ACTIVE, STORED, PACKED)', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        createMockItem({ value: '1000', state: 'ACTIVE' }),
        createMockItem({ value: '1000', state: 'STORED' }),
        createMockItem({ value: '1000', state: 'PACKED' }),
        createMockItem({ value: '1000', state: 'SOLD' }), // Not active
        createMockItem({ value: '1000', state: 'DISPOSED' }), // Not active
        createMockItem({ value: '1000', state: 'LOANED' }), // Not active
      ]);

      const report = await service.getCoverageGaps('user-1');

      expect(report.summary.totalHighValueItems).toBe(3);
    });

    describe('documentation detection', () => {
      it('detects missing receipt documentation', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [], // No receipt
            images: ['photo.jpg'],
            aiExtractedData: { serialNumber: 'SN123' },
            purchaseDate: '2025-01-01',
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].hasReceipt).toBe(false);
        expect(report.gaps[0].missingDocuments).toContain(MissingDocType.RECEIPT);
        expect(report.summary.itemsNeedingReceipts).toBe(1);
      });

      it('detects missing photo documentation', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [{ documentType: DocumentType.RECEIPT }],
            images: [], // No photos
            aiExtractedData: { serialNumber: 'SN123' },
            purchaseDate: '2025-01-01',
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].hasPhoto).toBe(false);
        expect(report.gaps[0].missingDocuments).toContain(MissingDocType.PHOTO);
        expect(report.summary.itemsNeedingPhotos).toBe(1);
      });

      it('detects missing serial number', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [{ documentType: DocumentType.RECEIPT }],
            images: ['photo.jpg'],
            aiExtractedData: {}, // No serial number
            purchaseDate: '2025-01-01',
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].hasSerialNumber).toBe(false);
        expect(report.gaps[0].missingDocuments).toContain(MissingDocType.SERIAL_NUMBER);
        expect(report.summary.itemsNeedingSerialNumbers).toBe(1);
      });

      it('detects missing purchase date', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [{ documentType: DocumentType.RECEIPT }],
            images: ['photo.jpg'],
            aiExtractedData: { serialNumber: 'SN123' },
            purchaseDate: null, // No purchase date
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].hasPurchaseDate).toBe(false);
        expect(report.gaps[0].missingDocuments).toContain(MissingDocType.PURCHASE_DATE);
        expect(report.summary.itemsNeedingPurchaseDate).toBe(1);
      });

      it('recognizes invoice as valid receipt documentation', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [{ documentType: DocumentType.INVOICE }], // Invoice counts as receipt
            images: ['photo.jpg'],
            aiExtractedData: { serialNumber: 'SN123' },
            purchaseDate: '2025-01-01',
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].hasReceipt).toBe(true);
        expect(report.gaps[0].missingDocuments).not.toContain(MissingDocType.RECEIPT);
      });
    });

    describe('documentation level (DocLevel)', () => {
      it('marks items with all premium docs as COMPLETE', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [{ documentType: DocumentType.RECEIPT }],
            images: ['photo.jpg'],
            aiExtractedData: { serialNumber: 'SN123' },
            purchaseDate: '2025-01-01',
            insurance: [], // Missing insurance to make it show in gaps
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].docLevel).toBe(DocLevel.COMPLETE);
        expect(report.summary.byDocLevel[DocLevel.COMPLETE].count).toBe(1);
      });

      it('marks items with photo + value as BASIC', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '1000', // Has value
            state: 'ACTIVE',
            documents: [], // No receipt
            images: ['photo.jpg'], // Has photo
            aiExtractedData: {}, // No serial
            purchaseDate: null, // No date
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].docLevel).toBe(DocLevel.BASIC);
        expect(report.summary.byDocLevel[DocLevel.BASIC].count).toBe(1);
      });

      it('marks items missing basic requirements as INCOMPLETE', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [],
            images: [], // No photo - fails basic requirement
            aiExtractedData: {},
            purchaseDate: null,
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].docLevel).toBe(DocLevel.INCOMPLETE);
        expect(report.summary.byDocLevel[DocLevel.INCOMPLETE].count).toBe(1);
      });
    });

    describe('risk level calculation', () => {
      it('assigns CRITICAL risk for items > $5000 without receipt', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '6000',
            state: 'ACTIVE',
            documents: [], // No receipt
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].riskLevel).toBe(GapRiskLevel.CRITICAL);
        expect(report.gaps[0].riskValue).toBe(6000);
      });

      it('assigns HIGH risk for items $1000-$5000 without receipt', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '2500',
            state: 'ACTIVE',
            documents: [],
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].riskLevel).toBe(GapRiskLevel.HIGH);
      });

      it('assigns MEDIUM risk for items $500-$1000 without receipt', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '750',
            state: 'ACTIVE',
            documents: [],
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].riskLevel).toBe(GapRiskLevel.MEDIUM);
      });

      it('assigns LOW risk when item has receipt (riskValue = 0)', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '6000',
            state: 'ACTIVE',
            documents: [{ documentType: DocumentType.RECEIPT }],
            images: [], // Still needs to show in gaps
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].riskLevel).toBe(GapRiskLevel.LOW);
        expect(report.gaps[0].riskValue).toBe(0);
      });
    });

    describe('insurance readiness score', () => {
      it('calculates 100% score when all items have all docs', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [{ documentType: DocumentType.RECEIPT }],
            images: ['photo.jpg'],
            aiExtractedData: { serialNumber: 'SN123' },
            purchaseDate: '2025-01-01',
            insurance: [{ id: 'ins-1' }],
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.summary.insuranceReadinessScore).toBe(100);
      });

      it('calculates partial score based on documentation completeness', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [{ documentType: DocumentType.RECEIPT }], // +1
            images: ['photo.jpg'], // +1
            aiExtractedData: {}, // No serial: 0
            purchaseDate: null, // No date: 0
            // No value counted as base: +1 (value > 0)
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        // 3 out of 5 possible points = 60%
        expect(report.summary.insuranceReadinessScore).toBe(60);
      });

      it('returns 100% when no high-value items exist', async () => {
        mockDb.query.items.findMany.mockResolvedValue([]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.summary.insuranceReadinessScore).toBe(100);
      });
    });

    describe('gap closure rate', () => {
      it('calculates rate based on items with ALL premium docs', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          // Complete item
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [{ documentType: DocumentType.RECEIPT }],
            images: ['photo.jpg'],
            aiExtractedData: { serialNumber: 'SN123' },
            purchaseDate: '2025-01-01',
            insurance: [{ id: 'ins-1' }],
          }),
          // Incomplete item
          createMockItem({
            value: '1000',
            state: 'ACTIVE',
            documents: [],
            images: [],
            aiExtractedData: {},
            purchaseDate: null,
          }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        // 1 out of 2 items have all premium docs = 50%
        expect(report.summary.gapClosureRate).toBe(50);
      });
    });

    describe('total exposure calculation', () => {
      it('sums up risk values for all gap items', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({ value: '2000', state: 'ACTIVE', documents: [] }),
          createMockItem({ value: '3000', state: 'ACTIVE', documents: [] }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.summary.totalExposure).toBe(5000);
      });

      it('excludes items with receipts from exposure', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({
            value: '2000',
            state: 'ACTIVE',
            documents: [{ documentType: DocumentType.RECEIPT }],
            images: [], // Still a gap
          }),
          createMockItem({ value: '3000', state: 'ACTIVE', documents: [] }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        // Only the item without receipt counts toward exposure
        expect(report.summary.totalExposure).toBe(3000);
      });
    });

    describe('sorting', () => {
      it('sorts gaps by risk value descending', async () => {
        mockDb.query.items.findMany.mockResolvedValue([
          createMockItem({ id: 'item-1', value: '500', state: 'ACTIVE', documents: [] }),
          createMockItem({ id: 'item-2', value: '3000', state: 'ACTIVE', documents: [] }),
          createMockItem({ id: 'item-3', value: '1500', state: 'ACTIVE', documents: [] }),
        ]);

        const report = await service.getCoverageGaps('user-1');

        expect(report.gaps[0].itemId).toBe('item-2'); // $3000
        expect(report.gaps[1].itemId).toBe('item-3'); // $1500
        expect(report.gaps[2].itemId).toBe('item-1'); // $500
      });
    });
  });

  describe('getItemGapDetails', () => {
    it('returns null for non-existent item', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      const result = await service.getItemGapDetails('nonexistent', 'user-1');

      expect(result.item).toBeNull();
      expect(result.quickActions).toEqual([]);
    });

    it('returns quick actions for each missing document type', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(
        createMockItem({
          id: 'item-1',
          value: '1000',
          state: 'ACTIVE',
          documents: [],
          images: [],
          aiExtractedData: {},
          purchaseDate: null,
          insurance: [],
        })
      );

      const result = await service.getItemGapDetails('item-1', 'user-1');

      expect(result.quickActions).toHaveLength(5); // receipt, photo, serial, date, insurance
      expect(result.quickActions.map((a) => a.type)).toEqual([
        MissingDocType.RECEIPT,
        MissingDocType.PHOTO,
        MissingDocType.SERIAL_NUMBER,
        MissingDocType.PURCHASE_DATE,
        MissingDocType.INSURANCE,
      ]);
    });

    it('includes action URLs for each missing doc type', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(
        createMockItem({
          id: 'item-123',
          value: '1000',
          documents: [],
          images: [],
        })
      );

      const result = await service.getItemGapDetails('item-123', 'user-1');

      const receiptAction = result.quickActions.find((a) => a.type === MissingDocType.RECEIPT);
      expect(receiptAction?.actionUrl).toContain('/items/item-123/documents/new');

      const photoAction = result.quickActions.find((a) => a.type === MissingDocType.PHOTO);
      expect(photoAction?.actionUrl).toContain('/items/item-123/edit');
    });
  });

  describe('getRecentHighValueItemsWithoutDocs', () => {
    it('returns items created within specified days', async () => {
      const recentDate = new Date();
      recentDate.setDate(recentDate.getDate() - 3);

      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10);

      mockDb.query.items.findMany.mockResolvedValue([
        createMockItem({
          value: '1000',
          state: 'ACTIVE',
          createdAt: recentDate,
          documents: [],
          images: [],
        }),
      ]);

      const result = await service.getRecentHighValueItemsWithoutDocs('user-1', { days: 7 });

      expect(result.length).toBe(1);
    });

    it('only includes items missing key documentation', async () => {
      const recentDate = new Date();

      mockDb.query.items.findMany.mockResolvedValue([
        // Has receipt and photo - should be excluded
        createMockItem({
          value: '1000',
          createdAt: recentDate,
          documents: [{ documentType: DocumentType.RECEIPT }],
          images: ['photo.jpg'],
        }),
        // Missing receipt - should be included
        createMockItem({
          value: '1000',
          createdAt: recentDate,
          documents: [],
          images: ['photo.jpg'],
        }),
      ]);

      const result = await service.getRecentHighValueItemsWithoutDocs('user-1');

      expect(result.length).toBe(1);
    });
  });

  describe('exportReport', () => {
    beforeEach(() => {
      mockDb.query.items.findMany.mockResolvedValue([
        createMockItem({
          value: '1000',
          state: 'ACTIVE',
          documents: [],
          images: [],
        }),
      ]);
    });

    it('exports as CSV by default', async () => {
      const result = await service.exportReport('user-1', { format: 'csv' });

      expect(result.mimeType).toBe('text/csv');
      expect(result.filename).toContain('.csv');
      expect(result.data).toContain('Item Name');
      expect(result.data).toContain('Doc Level');
    });

    it('exports as JSON when specified', async () => {
      const result = await service.exportReport('user-1', { format: 'json' });

      expect(result.mimeType).toBe('application/json');
      expect(result.filename).toContain('.json');

      const parsed = JSON.parse(result.data);
      expect(parsed).toHaveProperty('summary');
      expect(parsed).toHaveProperty('gaps');
    });

    it('includes doc level in CSV export', async () => {
      const result = await service.exportReport('user-1', { format: 'csv' });

      expect(result.data).toContain('Doc Level');
      expect(result.data).toContain('Has Purchase Date');
    });
  });
});

// Helper function to create mock items
function createMockItem(overrides: Partial<{
  id: string;
  name: string;
  value: string;
  currentValue: string;
  state: string;
  documents: Array<{ documentType: string }>;
  images: string[];
  aiExtractedData: Record<string, unknown>;
  purchaseDate: string | null;
  insurance: Array<{ id: string }>;
  currentLocation: { name: string } | null;
  currentArea: { name: string } | null;
  currentContainer: { name: string } | null;
  lastVerifiedAt: Date | null;
  category: string | null;
  createdAt: Date;
}> = {}) {
  return {
    id: overrides.id ?? 'item-1',
    name: overrides.name ?? 'Test Item',
    userId: 'user-1',
    value: overrides.value ?? '0',
    currentValue: overrides.currentValue ?? overrides.value ?? '0',
    state: overrides.state ?? 'ACTIVE',
    documents: overrides.documents ?? [],
    images: overrides.images ?? [],
    aiExtractedData: overrides.aiExtractedData ?? {},
    purchaseDate: overrides.purchaseDate ?? null,
    insurance: overrides.insurance ?? [],
    currentLocation: overrides.currentLocation ?? { name: 'Home' },
    currentArea: overrides.currentArea ?? { name: 'Living Room' },
    currentContainer: overrides.currentContainer ?? null,
    lastVerifiedAt: overrides.lastVerifiedAt ?? null,
    category: overrides.category ?? 'Electronics',
    createdAt: overrides.createdAt ?? new Date(),
  };
}

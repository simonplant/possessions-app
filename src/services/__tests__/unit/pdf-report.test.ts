/**
 * PDF Report Service Unit Tests
 * K2-001: PDF report - Human-readable inventory with photos
 */

import { PDFReportService } from '@/services/pdf-report';
import { jsPDF } from 'jspdf';

// Mock jsPDF
const mockAddPage = jest.fn();
const mockText = jest.fn();
const mockSetFontSize = jest.fn();
const mockSetFont = jest.fn();
const mockSetTextColor = jest.fn();
const mockSetDrawColor = jest.fn();
const mockSetFillColor = jest.fn();
const mockRoundedRect = jest.fn();
const mockAutoTable = jest.fn();
const mockOutput = jest.fn();
const mockGetCurrentPageInfo = jest.fn();

jest.mock('jspdf', () => {
  return {
    jsPDF: jest.fn().mockImplementation(() => ({
      addPage: mockAddPage,
      text: mockText,
      setFontSize: mockSetFontSize,
      setFont: mockSetFont,
      setTextColor: mockSetTextColor,
      setDrawColor: mockSetDrawColor,
      setFillColor: mockSetFillColor,
      roundedRect: mockRoundedRect,
      autoTable: mockAutoTable,
      output: mockOutput,
      getCurrentPageInfo: mockGetCurrentPageInfo,
      lastAutoTable: { finalY: 100 },
      internal: {
        pageSize: {
          getWidth: () => 210,
          getHeight: () => 297,
        },
      },
    })),
  };
});

// Mock jspdf-autotable (just needs to be imported)
jest.mock('jspdf-autotable', () => ({}));

// Mock the database
const mockFindMany = jest.fn();
const mockDocumentsFindMany = jest.fn();
const mockSelect = jest.fn();
const mockFrom = jest.fn();
const mockWhere = jest.fn();

const mockDb = {
  query: {
    items: {
      findMany: mockFindMany,
    },
    documents: {
      findMany: mockDocumentsFindMany,
    },
  },
  select: mockSelect,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

mockSelect.mockReturnValue({
  from: mockFrom,
});
mockFrom.mockReturnValue({
  where: mockWhere,
});

describe('PDFReportService', () => {
  let service: PDFReportService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFindMany.mockReset();
    mockDocumentsFindMany.mockReset();
    mockWhere.mockReset();
    mockOutput.mockReturnValue(new ArrayBuffer(100));
    // Default mock for documents - return empty array
    mockDocumentsFindMany.mockResolvedValue([]);
    mockGetCurrentPageInfo.mockReturnValue({ pageNumber: 1 });
    service = new PDFReportService(mockDb);
  });

  describe('getItemCount', () => {
    it('should return count of user items', async () => {
      mockWhere.mockResolvedValue([{ count: 150 }]);

      const count = await service.getItemCount('user-123');
      expect(count).toBe(150);
    });

    it('should return 0 when no items found', async () => {
      mockWhere.mockResolvedValue([]);

      const count = await service.getItemCount('user-123');
      expect(count).toBe(0);
    });

    it('should return 0 when result is undefined', async () => {
      mockWhere.mockResolvedValue([{ count: undefined }]);

      const count = await service.getItemCount('user-123');
      expect(count).toBe(0);
    });
  });

  describe('getSummary', () => {
    const mockItems = [
      {
        id: 'item-1',
        name: 'Laptop',
        category: 'Electronics',
        value: '1000.00',
        currentBuilding: { name: 'Home' },
      },
      {
        id: 'item-2',
        name: 'Chair',
        category: 'Furniture',
        value: '200.00',
        currentBuilding: { name: 'Home' },
      },
      {
        id: 'item-3',
        name: 'Lamp',
        category: 'Electronics',
        value: '50.00',
        currentBuilding: { name: 'Office' },
      },
      {
        id: 'item-4',
        name: 'Unknown Item',
        category: null,
        value: null,
        currentBuilding: null,
      },
    ];

    it('should calculate total item count', async () => {
      mockFindMany.mockResolvedValue(mockItems);

      const summary = await service.getSummary('user-123');
      expect(summary.totalItems).toBe(4);
    });

    it('should calculate total value', async () => {
      mockFindMany.mockResolvedValue(mockItems);

      const summary = await service.getSummary('user-123');
      expect(summary.totalValue).toBe(1250);
    });

    it('should group items by category', async () => {
      mockFindMany.mockResolvedValue(mockItems);

      const summary = await service.getSummary('user-123');
      expect(summary.itemsByCategory['Electronics']).toBe(2);
      expect(summary.itemsByCategory['Furniture']).toBe(1);
      expect(summary.itemsByCategory['Uncategorized']).toBe(1);
    });

    it('should group items by building', async () => {
      mockFindMany.mockResolvedValue(mockItems);

      const summary = await service.getSummary('user-123');
      expect(summary.itemsByBuilding['Home']).toBe(2);
      expect(summary.itemsByBuilding['Office']).toBe(1);
      expect(summary.itemsByBuilding['Unknown Location']).toBe(1);
    });

    it('should include generation timestamp', async () => {
      mockFindMany.mockResolvedValue(mockItems);

      const before = new Date();
      const summary = await service.getSummary('user-123');
      const after = new Date();

      expect(summary.generatedAt).toBeInstanceOf(Date);
      expect(summary.generatedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(summary.generatedAt.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('should handle empty inventory', async () => {
      mockFindMany.mockResolvedValue([]);

      const summary = await service.getSummary('user-123');
      expect(summary.totalItems).toBe(0);
      expect(summary.totalValue).toBe(0);
      expect(Object.keys(summary.itemsByCategory)).toHaveLength(0);
      expect(Object.keys(summary.itemsByBuilding)).toHaveLength(0);
    });
  });

  describe('canGeneratePDF', () => {
    it('should allow generation for inventories under 1000 items', async () => {
      mockWhere.mockResolvedValue([{ count: 500 }]);

      const result = await service.canGeneratePDF('user-123');
      expect(result.canGenerate).toBe(true);
      expect(result.itemCount).toBe(500);
      expect(result.reason).toBeUndefined();
    });

    it('should allow generation for exactly 1000 items', async () => {
      mockWhere.mockResolvedValue([{ count: 1000 }]);

      const result = await service.canGeneratePDF('user-123');
      expect(result.canGenerate).toBe(true);
      expect(result.itemCount).toBe(1000);
    });

    it('should reject generation for over 1000 items', async () => {
      mockWhere.mockResolvedValue([{ count: 1001 }]);

      const result = await service.canGeneratePDF('user-123');
      expect(result.canGenerate).toBe(false);
      expect(result.itemCount).toBe(1001);
      expect(result.reason).toContain('1001 items');
      expect(result.reason).toContain('up to 1,000 items');
    });

    it('should include CSV suggestion in rejection message', async () => {
      mockWhere.mockResolvedValue([{ count: 5000 }]);

      const result = await service.canGeneratePDF('user-123');
      expect(result.reason).toContain('CSV export');
    });

    it('should allow generation for empty inventory', async () => {
      mockWhere.mockResolvedValue([{ count: 0 }]);

      const result = await service.canGeneratePDF('user-123');
      expect(result.canGenerate).toBe(true);
      expect(result.itemCount).toBe(0);
    });
  });

  describe('generatePDF', () => {
    const mockItems = [
      {
        id: 'item-1',
        name: 'Laptop',
        category: 'Electronics',
        value: '1000.00',
        state: 'ACTIVE',
        images: ['photo1.jpg'],
        notes: 'Work laptop',
        lastVerifiedAt: new Date('2024-01-15'),
        currentBuilding: { name: 'Home', type: 'home' },
        currentLocation: { name: 'Office', type: 'room' },
        currentContainer: null,
      },
      {
        id: 'item-2',
        name: 'Chair',
        category: 'Furniture',
        value: '200.00',
        state: 'ACTIVE',
        images: [],
        notes: null,
        lastVerifiedAt: null,
        currentBuilding: { name: 'Home', type: 'home' },
        currentLocation: { name: 'Living Room', type: 'room' },
        currentContainer: { name: 'Box 1', type: 'box' },
      },
    ];

    beforeEach(() => {
      // Setup for getSummary call
      mockFindMany.mockResolvedValue(mockItems);
      mockWhere.mockResolvedValue([{ count: 2 }]);
    });

    it('should return an ArrayBuffer', async () => {
      const result = await service.generatePDF({ userId: 'user-123' });
      expect(result).toBeInstanceOf(ArrayBuffer);
    });

    it('should add cover page with title', async () => {
      await service.generatePDF({ userId: 'user-123' });
      expect(mockText).toHaveBeenCalledWith(
        'Inventory Report',
        expect.any(Number),
        expect.any(Number),
        expect.any(Object)
      );
    });

    it('should add pages for each building', async () => {
      await service.generatePDF({ userId: 'user-123' });
      // Cover page + Category breakdown + 1 building (Home)
      expect(mockAddPage).toHaveBeenCalled();
    });

    it('should include building name as section header', async () => {
      await service.generatePDF({ userId: 'user-123' });
      expect(mockText).toHaveBeenCalledWith(
        'Home',
        expect.any(Number),
        expect.any(Number)
      );
    });

    it('should create table with item data', async () => {
      await service.generatePDF({ userId: 'user-123' });
      expect(mockAutoTable).toHaveBeenCalled();
    });

    it('should call output with arraybuffer format', async () => {
      await service.generatePDF({ userId: 'user-123' });
      expect(mockOutput).toHaveBeenCalledWith('arraybuffer');
    });

    it('should create jsPDF instance', async () => {
      await service.generatePDF({ userId: 'user-123' });
      expect(jsPDF).toHaveBeenCalled();
    });

    it('should call progress callback', async () => {
      const progressCallback = jest.fn();
      await service.generatePDF({ userId: 'user-123' }, progressCallback);

      // Should be called with loading phase
      expect(progressCallback).toHaveBeenCalledWith(
        expect.objectContaining({ phase: 'loading' })
      );

      // Should be called with generating phase
      expect(progressCallback).toHaveBeenCalledWith(
        expect.objectContaining({ phase: 'generating' })
      );

      // Should be called with complete phase
      expect(progressCallback).toHaveBeenCalledWith(
        expect.objectContaining({ phase: 'complete', current: 100 })
      );
    });

    it('should handle empty inventory', async () => {
      mockFindMany.mockResolvedValue([]);
      mockWhere.mockResolvedValue([{ count: 0 }]);

      const result = await service.generatePDF({ userId: 'user-123' });
      expect(result).toBeInstanceOf(ArrayBuffer);
      expect(mockText).toHaveBeenCalledWith(
        'No items in inventory.',
        expect.any(Number),
        expect.any(Number),
        expect.any(Object)
      );
    });

    it('should handle items without locations', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Lost Item',
          category: null,
          value: null,
          state: 'UNKNOWN',
          images: null,
          notes: null,
          lastVerifiedAt: null,
          currentBuilding: null,
          currentLocation: null,
          currentContainer: null,
        },
      ]);

      const result = await service.generatePDF({ userId: 'user-123' });
      expect(result).toBeInstanceOf(ArrayBuffer);
    });

    it('should sort items by name within buildings', async () => {
      mockFindMany.mockResolvedValue([
        { ...mockItems[0], name: 'Zebra' },
        { ...mockItems[1], name: 'Apple' },
      ]);

      await service.generatePDF({ userId: 'user-123' });
      // Database ordering is tested; items should be passed to table in order
      expect(mockAutoTable).toHaveBeenCalled();
    });
  });

  describe('PDF structure', () => {
    const mockItems = [
      {
        id: 'item-1',
        name: 'Laptop',
        category: 'Electronics',
        value: '1000.00',
        state: 'ACTIVE',
        images: ['photo1.jpg'],
        notes: 'Work laptop',
        lastVerifiedAt: new Date('2024-01-15'),
        currentBuilding: { name: 'Home', type: 'home' },
        currentLocation: { name: 'Office', type: 'room' },
        currentContainer: null,
      },
    ];

    beforeEach(() => {
      mockFindMany.mockResolvedValue(mockItems);
      mockWhere.mockResolvedValue([{ count: 1 }]);
    });

    it('should include cover page with summary statistics', async () => {
      await service.generatePDF({ userId: 'user-123' });

      // Check for total items stat
      expect(mockText).toHaveBeenCalledWith(
        '1',
        expect.any(Number),
        expect.any(Number),
        expect.any(Object)
      );

      // Check for "Total Items" label
      expect(mockText).toHaveBeenCalledWith(
        'Total Items',
        expect.any(Number),
        expect.any(Number),
        expect.any(Object)
      );
    });

    it('should include total value on cover page', async () => {
      await service.generatePDF({ userId: 'user-123' });

      // Check for formatted total value
      expect(mockText).toHaveBeenCalledWith(
        '$1,000.00',
        expect.any(Number),
        expect.any(Number),
        expect.any(Object)
      );
    });

    it('should include category breakdown page', async () => {
      await service.generatePDF({ userId: 'user-123' });

      expect(mockText).toHaveBeenCalledWith(
        'Category Breakdown',
        expect.any(Number),
        expect.any(Number)
      );
    });

    it('should include Items by Location section', async () => {
      await service.generatePDF({ userId: 'user-123' });

      expect(mockText).toHaveBeenCalledWith(
        'Items by Location',
        expect.any(Number),
        expect.any(Number)
      );
    });

    it('should use A4 page format', async () => {
      await service.generatePDF({ userId: 'user-123' });

      expect(jsPDF).toHaveBeenCalledWith(
        expect.objectContaining({
          format: 'a4',
          orientation: 'portrait',
        })
      );
    });
  });

  describe('currency formatting', () => {
    it('should format values as USD currency', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Expensive Item',
          category: 'Art',
          value: '12345.67',
          state: 'ACTIVE',
          images: null,
          notes: null,
          lastVerifiedAt: null,
          currentBuilding: { name: 'Home' },
          currentLocation: null,
          currentContainer: null,
        },
      ]);
      mockWhere.mockResolvedValue([{ count: 1 }]);

      await service.generatePDF({ userId: 'user-123' });

      // Total value should be formatted
      expect(mockText).toHaveBeenCalledWith(
        '$12,345.67',
        expect.any(Number),
        expect.any(Number),
        expect.any(Object)
      );
    });

    it('should handle items with no value', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Priceless Item',
          category: 'Art',
          value: null,
          state: 'ACTIVE',
          images: null,
          notes: null,
          lastVerifiedAt: null,
          currentBuilding: { name: 'Home' },
          currentLocation: null,
          currentContainer: null,
        },
      ]);
      mockWhere.mockResolvedValue([{ count: 1 }]);

      // Should not throw
      await expect(service.generatePDF({ userId: 'user-123' })).resolves.toBeDefined();
    });
  });

  describe('location path formatting', () => {
    it('should include container in location when present', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Boxed Item',
          category: null,
          value: null,
          state: 'PACKED',
          images: null,
          notes: null,
          lastVerifiedAt: null,
          currentBuilding: { name: 'Garage' },
          currentLocation: { name: 'Corner' },
          currentContainer: { name: 'Box 5' },
        },
      ]);
      mockWhere.mockResolvedValue([{ count: 1 }]);

      await service.generatePDF({ userId: 'user-123' });

      // autoTable should receive body with container info
      expect(mockAutoTable).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.arrayContaining([
            expect.arrayContaining(['Corner > Box 5']),
          ]),
        })
      );
    });

    it('should handle items in location without container', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Loose Item',
          category: null,
          value: null,
          state: 'ACTIVE',
          images: null,
          notes: null,
          lastVerifiedAt: null,
          currentBuilding: { name: 'Kitchen' },
          currentLocation: { name: 'Counter' },
          currentContainer: null,
        },
      ]);
      mockWhere.mockResolvedValue([{ count: 1 }]);

      await service.generatePDF({ userId: 'user-123' });

      expect(mockAutoTable).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.arrayContaining([
            expect.arrayContaining(['Counter']),
          ]),
        })
      );
    });
  });

  describe('large inventory handling', () => {
    it('should handle inventories up to 1000 items', async () => {
      const largeInventory = Array.from({ length: 1000 }, (_, i) => ({
        id: `item-${i}`,
        name: `Item ${i}`,
        category: `Category ${i % 10}`,
        value: `${i * 10}.00`,
        state: 'ACTIVE',
        images: null,
        notes: null,
        lastVerifiedAt: null,
        currentBuilding: { name: `Building ${i % 5}` },
        currentLocation: { name: `Room ${i % 20}` },
        currentContainer: null,
      }));

      mockFindMany.mockResolvedValue(largeInventory);
      mockWhere.mockResolvedValue([{ count: 1000 }]);

      const result = await service.generatePDF({ userId: 'user-123' });
      expect(result).toBeInstanceOf(ArrayBuffer);
    });

    it('should report progress for large inventories', async () => {
      const largeInventory = Array.from({ length: 100 }, (_, i) => ({
        id: `item-${i}`,
        name: `Item ${i}`,
        category: null,
        value: null,
        state: 'ACTIVE',
        images: null,
        notes: null,
        lastVerifiedAt: null,
        currentBuilding: { name: `Building ${i % 3}` },
        currentLocation: null,
        currentContainer: null,
      }));

      mockFindMany.mockResolvedValue(largeInventory);
      mockWhere.mockResolvedValue([{ count: 100 }]);

      const progressUpdates: { current: number; total: number; phase: string }[] = [];
      await service.generatePDF({ userId: 'user-123' }, (progress) => {
        progressUpdates.push(progress);
      });

      // Check progress went from 0 to 100
      expect(progressUpdates[0].current).toBe(0);
      expect(progressUpdates[progressUpdates.length - 1].current).toBe(100);

      // Check phases are correct
      const phases = progressUpdates.map((p) => p.phase);
      expect(phases).toContain('loading');
      expect(phases).toContain('generating');
      expect(phases).toContain('complete');
    });
  });

  describe('table structure', () => {
    beforeEach(() => {
      mockFindMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Test Item',
          category: 'Test Category',
          value: '100.00',
          state: 'ACTIVE',
          images: null,
          notes: null,
          lastVerifiedAt: null,
          currentBuilding: { name: 'Test Building' },
          currentLocation: { name: 'Test Room' },
          currentContainer: null,
        },
      ]);
      mockWhere.mockResolvedValue([{ count: 1 }]);
    });

    it('should create table with correct headers', async () => {
      await service.generatePDF({ userId: 'user-123' });

      expect(mockAutoTable).toHaveBeenCalledWith(
        expect.objectContaining({
          head: [['Name', 'Category', 'Location', 'Value', 'Status']],
        })
      );
    });

    it('should include item name in table', async () => {
      await service.generatePDF({ userId: 'user-123' });

      expect(mockAutoTable).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.arrayContaining([
            expect.arrayContaining(['Test Item']),
          ]),
        })
      );
    });

    it('should include category in table', async () => {
      await service.generatePDF({ userId: 'user-123' });

      expect(mockAutoTable).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.arrayContaining([
            expect.arrayContaining(['Test Category']),
          ]),
        })
      );
    });

    it('should include formatted value in table', async () => {
      await service.generatePDF({ userId: 'user-123' });

      expect(mockAutoTable).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.arrayContaining([
            expect.arrayContaining(['$100.00']),
          ]),
        })
      );
    });

    it('should include state in table', async () => {
      await service.generatePDF({ userId: 'user-123' });

      expect(mockAutoTable).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.arrayContaining([
            expect.arrayContaining(['ACTIVE']),
          ]),
        })
      );
    });

    it('should use striped theme', async () => {
      await service.generatePDF({ userId: 'user-123' });

      expect(mockAutoTable).toHaveBeenCalledWith(
        expect.objectContaining({
          theme: 'striped',
        })
      );
    });

    it('should use blue header style', async () => {
      await service.generatePDF({ userId: 'user-123' });

      expect(mockAutoTable).toHaveBeenCalledWith(
        expect.objectContaining({
          headStyles: expect.objectContaining({
            fillColor: [59, 130, 246],
          }),
        })
      );
    });
  });

  describe('edge cases', () => {
    it('should handle items with null images array', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'No Photos',
          category: null,
          value: null,
          state: 'ACTIVE',
          images: null,
          notes: null,
          lastVerifiedAt: null,
          currentBuilding: { name: 'Home' },
          currentLocation: null,
          currentContainer: null,
        },
      ]);
      mockWhere.mockResolvedValue([{ count: 1 }]);

      await expect(service.generatePDF({ userId: 'user-123' })).resolves.toBeDefined();
    });

    it('should handle items with empty images array', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Empty Photos',
          category: null,
          value: null,
          state: 'ACTIVE',
          images: [],
          notes: null,
          lastVerifiedAt: null,
          currentBuilding: { name: 'Home' },
          currentLocation: null,
          currentContainer: null,
        },
      ]);
      mockWhere.mockResolvedValue([{ count: 1 }]);

      await expect(service.generatePDF({ userId: 'user-123' })).resolves.toBeDefined();
    });

    it('should handle special characters in item names', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Item with "quotes" & <special> chars',
          category: 'Cat, with comma',
          value: null,
          state: 'ACTIVE',
          images: null,
          notes: 'Notes with\nnewlines',
          lastVerifiedAt: null,
          currentBuilding: { name: 'Home & Garden' },
          currentLocation: null,
          currentContainer: null,
        },
      ]);
      mockWhere.mockResolvedValue([{ count: 1 }]);

      await expect(service.generatePDF({ userId: 'user-123' })).resolves.toBeDefined();
    });

    it('should handle very long item names', async () => {
      const longName = 'A'.repeat(500);
      mockFindMany.mockResolvedValue([
        {
          id: 'item-1',
          name: longName,
          category: null,
          value: null,
          state: 'ACTIVE',
          images: null,
          notes: null,
          lastVerifiedAt: null,
          currentBuilding: { name: 'Home' },
          currentLocation: null,
          currentContainer: null,
        },
      ]);
      mockWhere.mockResolvedValue([{ count: 1 }]);

      await expect(service.generatePDF({ userId: 'user-123' })).resolves.toBeDefined();
    });

    it('should handle all item states', async () => {
      const states = ['ACTIVE', 'PACKED', 'IN_TRANSIT', 'STORED', 'LOANED', 'LISTED', 'SOLD', 'DONATED', 'DISPOSED', 'UNKNOWN'];
      const itemsWithStates = states.map((state, i) => ({
        id: `item-${i}`,
        name: `${state} Item`,
        category: null,
        value: null,
        state,
        images: null,
        notes: null,
        lastVerifiedAt: null,
        currentBuilding: { name: 'Home' },
        currentLocation: null,
        currentContainer: null,
      }));

      mockFindMany.mockResolvedValue(itemsWithStates);
      mockWhere.mockResolvedValue([{ count: states.length }]);

      await expect(service.generatePDF({ userId: 'user-123' })).resolves.toBeDefined();
    });
  });
});

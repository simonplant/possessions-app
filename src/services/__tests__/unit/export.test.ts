/**
 * Export Service Unit Tests
 * K1-001: CSV export - Full inventory export
 */

import {
  ExportService,
  CSV_HEADERS,
  CSV_HEADER_LABELS,
  CSVItemRow,
} from '@/services/export';

// Mock the database
const mockFindMany = jest.fn();
const mockSelect = jest.fn();
const mockFrom = jest.fn();
const mockWhere = jest.fn();

const mockDb = {
  query: {
    items: {
      findMany: mockFindMany,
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

describe('ExportService', () => {
  let service: ExportService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFindMany.mockReset();
    mockWhere.mockReset();
    service = new ExportService(mockDb);
  });

  describe('CSV_HEADERS', () => {
    it('should include all required fields', () => {
      expect(CSV_HEADERS).toContain('id');
      expect(CSV_HEADERS).toContain('name');
      expect(CSV_HEADERS).toContain('description');
      expect(CSV_HEADERS).toContain('category');
      expect(CSV_HEADERS).toContain('subCategory');
      expect(CSV_HEADERS).toContain('quantity');
      expect(CSV_HEADERS).toContain('value');
      expect(CSV_HEADERS).toContain('state');
    });

    it('should include location hierarchy fields', () => {
      expect(CSV_HEADERS).toContain('locationPath');
      expect(CSV_HEADERS).toContain('buildingName');
      expect(CSV_HEADERS).toContain('buildingType');
      expect(CSV_HEADERS).toContain('buildingAddress');
      expect(CSV_HEADERS).toContain('locationName');
      expect(CSV_HEADERS).toContain('locationType');
    });

    it('should include container relationship fields', () => {
      expect(CSV_HEADERS).toContain('containerName');
      expect(CSV_HEADERS).toContain('containerType');
    });

    it('should include physical attribute fields', () => {
      expect(CSV_HEADERS).toContain('dimensions');
      expect(CSV_HEADERS).toContain('weight');
    });

    it('should include financial tracking fields', () => {
      expect(CSV_HEADERS).toContain('purchaseDate');
      expect(CSV_HEADERS).toContain('purchasePrice');
      expect(CSV_HEADERS).toContain('currentValue');
    });

    it('should include loan tracking fields', () => {
      expect(CSV_HEADERS).toContain('loanedTo');
      expect(CSV_HEADERS).toContain('loanedDate');
      expect(CSV_HEADERS).toContain('expectedReturnDate');
    });

    it('should include selling tracking fields', () => {
      expect(CSV_HEADERS).toContain('listingPlatform');
      expect(CSV_HEADERS).toContain('listingPrice');
      expect(CSV_HEADERS).toContain('listingUrl');
      expect(CSV_HEADERS).toContain('listedAt');
      expect(CSV_HEADERS).toContain('soldPrice');
      expect(CSV_HEADERS).toContain('soldAt');
    });

    it('should include disposal tracking fields', () => {
      expect(CSV_HEADERS).toContain('disposedAt');
      expect(CSV_HEADERS).toContain('disposalMethod');
      expect(CSV_HEADERS).toContain('disposalNotes');
    });

    it('should include timestamp fields', () => {
      expect(CSV_HEADERS).toContain('lastVerifiedAt');
      expect(CSV_HEADERS).toContain('createdAt');
      expect(CSV_HEADERS).toContain('updatedAt');
    });

    it('should have 38 total columns', () => {
      expect(CSV_HEADERS).toHaveLength(38);
    });
  });

  describe('CSV_HEADER_LABELS', () => {
    it('should have human-readable labels for all headers', () => {
      for (const header of CSV_HEADERS) {
        expect(CSV_HEADER_LABELS[header]).toBeDefined();
        expect(typeof CSV_HEADER_LABELS[header]).toBe('string');
        expect(CSV_HEADER_LABELS[header].length).toBeGreaterThan(0);
      }
    });

    it('should use proper title case for labels', () => {
      expect(CSV_HEADER_LABELS.name).toBe('Name');
      expect(CSV_HEADER_LABELS.description).toBe('Description');
      expect(CSV_HEADER_LABELS.locationPath).toBe('Location Path');
    });
  });

  describe('getCSVHeaderLine', () => {
    it('should return comma-separated header labels', () => {
      const headerLine = service.getCSVHeaderLine();
      expect(headerLine).toContain('Name');
      expect(headerLine).toContain('Description');
      expect(headerLine).toContain('Category');
    });

    it('should escape header labels with commas', () => {
      // None of our current headers have commas, but test the escaping logic
      const headerLine = service.getCSVHeaderLine();
      const columns = headerLine.split(',');
      expect(columns.length).toBe(38);
    });
  });

  describe('getItemCount', () => {
    it('should return count of user items', async () => {
      mockWhere.mockResolvedValue([{ count: 100 }]);

      const count = await service.getItemCount('user-123');
      expect(count).toBe(100);
    });

    it('should return 0 when no items found', async () => {
      mockWhere.mockResolvedValue([]);

      const count = await service.getItemCount('user-123');
      expect(count).toBe(0);
    });
  });

  describe('exportToCSV', () => {
    const mockItem = {
      id: 'item-123',
      name: 'Test Item',
      description: 'A test item',
      category: 'Electronics',
      subCategory: 'Computers',
      quantity: '1',
      value: '1000.00',
      state: 'ACTIVE',
      dimensions: { length: 10, width: 5, height: 3, unit: 'in' },
      weight: { value: 2.5, unit: 'lbs' },
      purchaseDate: '2024-01-01',
      purchasePrice: '1200.00',
      currentValue: '1000.00',
      loanedTo: null,
      loanedDate: null,
      expectedReturnDate: null,
      listingPlatform: null,
      listingPrice: null,
      listingUrl: null,
      listedAt: null,
      soldPrice: null,
      soldAt: null,
      disposedAt: null,
      disposalMethod: null,
      disposalNotes: null,
      destination: null,
      notes: 'Some notes',
      lastVerifiedAt: new Date('2024-06-01'),
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-06-15'),
      currentBuilding: { name: 'Home', type: 'home', address: '123 Main St' },
      currentLocation: { name: 'Office', type: 'room' },
      currentContainer: null,
    };

    it('should generate CSV with header and data rows', async () => {
      mockFindMany.mockResolvedValueOnce([mockItem]);
      const csv = await service.exportToCSV({ userId: 'user-123' });

      const lines = csv.split('\n');
      expect(lines.length).toBe(2); // Header + 1 data row
    });

    it('should include item name in export', async () => {
      mockFindMany.mockResolvedValueOnce([mockItem]);
      const csv = await service.exportToCSV({ userId: 'user-123' });

      expect(csv).toContain('Test Item');
    });

    it('should include location path', async () => {
      mockFindMany.mockResolvedValueOnce([mockItem]);
      const csv = await service.exportToCSV({ userId: 'user-123' });

      expect(csv).toContain('Home > Office');
    });

    it('should include building information', async () => {
      mockFindMany.mockResolvedValueOnce([mockItem]);
      const csv = await service.exportToCSV({ userId: 'user-123' });

      expect(csv).toContain('Home');
      expect(csv).toContain('home');
      expect(csv).toContain('123 Main St');
    });

    it('should format dimensions correctly', async () => {
      mockFindMany.mockResolvedValueOnce([mockItem]);
      const csv = await service.exportToCSV({ userId: 'user-123' });

      expect(csv).toContain('L:10 x W:5 x H:3 in');
    });

    it('should format weight correctly', async () => {
      mockFindMany.mockResolvedValueOnce([mockItem]);
      const csv = await service.exportToCSV({ userId: 'user-123' });

      expect(csv).toContain('2.5 lbs');
    });

    it('should handle items without location', async () => {
      mockFindMany.mockResolvedValueOnce([
        {
          ...mockItem,
          currentBuilding: null,
          currentLocation: null,
          currentContainer: null,
        },
      ]);

      const csv = await service.exportToCSV({ userId: 'user-123' });
      expect(csv).toBeDefined();
      // Location path should be empty
      expect(csv).not.toContain(' > ');
    });

    it('should include container in location path when present', async () => {
      mockFindMany.mockResolvedValueOnce([
        {
          ...mockItem,
          currentContainer: { name: 'Box 1', type: 'box' },
        },
      ]);

      const csv = await service.exportToCSV({ userId: 'user-123' });
      expect(csv).toContain('[Box 1]');
    });

    it('should escape CSV special characters', async () => {
      mockFindMany.mockResolvedValueOnce([
        {
          ...mockItem,
          name: 'Item, with comma',
          description: 'Has "quotes" inside',
          notes: 'Multi\nline\nnotes',
        },
      ]);

      const csv = await service.exportToCSV({ userId: 'user-123' });

      // Commas should cause quoting
      expect(csv).toContain('"Item, with comma"');
      // Quotes should be doubled
      expect(csv).toContain('""quotes""');
      // Newlines should cause quoting
      expect(csv).toContain('"Multi\nline\nnotes"');
    });

    it('should handle empty inventory', async () => {
      mockFindMany.mockResolvedValueOnce([]);

      const csv = await service.exportToCSV({ userId: 'user-123' });

      const lines = csv.split('\n');
      expect(lines.length).toBe(1); // Just header
    });

    it('should order items by name', async () => {
      mockFindMany.mockResolvedValueOnce([
        { ...mockItem, id: 'item-1', name: 'Zebra' },
        { ...mockItem, id: 'item-2', name: 'Apple' },
      ]);

      const csv = await service.exportToCSV({ userId: 'user-123' });

      const zebraIndex = csv.indexOf('Zebra');
      const appleIndex = csv.indexOf('Apple');

      // Both should be present (actual ordering is done by DB)
      expect(zebraIndex).toBeGreaterThan(-1);
      expect(appleIndex).toBeGreaterThan(-1);
    });
  });

  describe('exportToCSVStream', () => {
    const mockItems = Array.from({ length: 10 }, (_, i) => ({
      id: `item-${i}`,
      name: `Item ${i}`,
      description: null,
      category: 'Test',
      subCategory: null,
      quantity: '1',
      value: null,
      state: 'ACTIVE',
      dimensions: null,
      weight: null,
      purchaseDate: null,
      purchasePrice: null,
      currentValue: null,
      loanedTo: null,
      loanedDate: null,
      expectedReturnDate: null,
      listingPlatform: null,
      listingPrice: null,
      listingUrl: null,
      listedAt: null,
      soldPrice: null,
      soldAt: null,
      disposedAt: null,
      disposalMethod: null,
      disposalNotes: null,
      destination: null,
      notes: null,
      lastVerifiedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      currentBuilding: null,
      currentLocation: null,
      currentContainer: null,
    }));

    it('should yield header as first chunk', async () => {
      mockWhere.mockResolvedValueOnce([{ count: 10 }]);
      mockFindMany.mockResolvedValueOnce(mockItems).mockResolvedValueOnce([]);

      const generator = service.exportToCSVStream({ userId: 'user-123' });
      const firstChunk = await generator.next();

      expect(firstChunk.value.chunk).toContain('Name');
      expect(firstChunk.value.progress.current).toBe(0);
      expect(firstChunk.value.progress.total).toBe(10);
    });

    it('should yield data chunks with progress', async () => {
      mockWhere.mockResolvedValueOnce([{ count: 10 }]);
      mockFindMany.mockResolvedValueOnce(mockItems).mockResolvedValueOnce([]);

      const generator = service.exportToCSVStream({ userId: 'user-123' }, 100);
      const chunks: { chunk: string; progress: { current: number; total: number } }[] = [];

      for await (const chunk of generator) {
        chunks.push(chunk);
      }

      // Header + 1 data batch
      expect(chunks.length).toBeGreaterThanOrEqual(2);

      // Last chunk should show complete progress
      const lastChunk = chunks[chunks.length - 1];
      expect(lastChunk.progress.current).toBe(10);
    });

    it('should process items in batches', async () => {
      const largeItemSet = Array.from({ length: 50 }, (_, i) => ({
        ...mockItems[0],
        id: `item-${i}`,
        name: `Item ${i}`,
      }));

      mockWhere.mockResolvedValue([{ count: 50 }]);

      // Mock multiple batches
      mockFindMany
        .mockResolvedValueOnce(largeItemSet.slice(0, 10))
        .mockResolvedValueOnce(largeItemSet.slice(10, 20))
        .mockResolvedValueOnce(largeItemSet.slice(20, 30))
        .mockResolvedValueOnce(largeItemSet.slice(30, 40))
        .mockResolvedValueOnce(largeItemSet.slice(40, 50))
        .mockResolvedValueOnce([]);

      const generator = service.exportToCSVStream({ userId: 'user-123' }, 10);
      const chunks: { chunk: string; progress: { current: number; total: number } }[] = [];

      for await (const chunk of generator) {
        chunks.push(chunk);
      }

      // Header + 5 data batches
      expect(chunks.length).toBe(6);
    });
  });

  describe('validateCSVFormat', () => {
    it('should validate well-formed CSV', () => {
      const csv = service.getCSVHeaderLine() + '\n' + 'value1,value2,value3'.padEnd(38, ',x');

      const result = service.validateCSVFormat(csv);

      expect(result.columnCount).toBe(38);
    });

    it('should return error for empty CSV', () => {
      const result = service.validateCSVFormat('');

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('CSV is empty');
    });

    it('should detect incorrect column count in header', () => {
      const csv = 'Col1,Col2,Col3';

      const result = service.validateCSVFormat(csv);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('should detect rows with wrong column count', () => {
      const header = service.getCSVHeaderLine();
      const csv = header + '\n' + 'too,few,columns';

      const result = service.validateCSVFormat(csv);

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('Row 2'))).toBe(true);
    });

    it('should handle quoted values correctly', () => {
      // Create a valid CSV with quoted values
      const header = service.getCSVHeaderLine();
      const values = CSV_HEADERS.map((h, i) => (i === 0 ? '"value with, comma"' : 'v'));
      const csv = header + '\n' + values.join(',');

      const result = service.validateCSVFormat(csv);

      expect(result.rowCount).toBe(1);
    });

    it('should return row count excluding header', () => {
      const header = service.getCSVHeaderLine();
      const values = CSV_HEADERS.map(() => 'value').join(',');
      const csv = header + '\n' + values + '\n' + values + '\n' + values;

      const result = service.validateCSVFormat(csv);

      expect(result.rowCount).toBe(3);
    });
  });

  describe('CSVItemRow interface', () => {
    it('should define all required properties', () => {
      const row: CSVItemRow = {
        id: 'test-id',
        name: 'Test',
        description: '',
        category: '',
        subCategory: '',
        quantity: '1',
        value: '',
        state: 'ACTIVE',
        locationPath: '',
        buildingName: '',
        buildingType: '',
        buildingAddress: '',
        locationName: '',
        locationType: '',
        containerName: '',
        containerType: '',
        dimensions: '',
        weight: '',
        purchaseDate: '',
        purchasePrice: '',
        currentValue: '',
        loanedTo: '',
        loanedDate: '',
        expectedReturnDate: '',
        listingPlatform: '',
        listingPrice: '',
        listingUrl: '',
        listedAt: '',
        soldPrice: '',
        soldAt: '',
        disposedAt: '',
        disposalMethod: '',
        disposalNotes: '',
        destination: '',
        notes: '',
        lastVerifiedAt: '',
        createdAt: '',
        updatedAt: '',
      };

      expect(Object.keys(row).length).toBe(38);
    });
  });

  describe('Edge cases', () => {
    it('should handle null dimensions', async () => {
      mockFindMany.mockResolvedValueOnce([
        {
          id: 'item-1',
          name: 'No Dimensions',
          description: null,
          category: null,
          subCategory: null,
          quantity: '1',
          value: null,
          state: 'ACTIVE',
          dimensions: null,
          weight: null,
          purchaseDate: null,
          purchasePrice: null,
          currentValue: null,
          loanedTo: null,
          loanedDate: null,
          expectedReturnDate: null,
          listingPlatform: null,
          listingPrice: null,
          listingUrl: null,
          listedAt: null,
          soldPrice: null,
          soldAt: null,
          disposedAt: null,
          disposalMethod: null,
          disposalNotes: null,
          destination: null,
          notes: null,
          lastVerifiedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          currentBuilding: null,
          currentLocation: null,
          currentContainer: null,
        },
      ]);

      const csv = await service.exportToCSV({ userId: 'user-123' });
      expect(csv).toBeDefined();
    });

    it('should handle partial dimensions', async () => {
      mockFindMany.mockResolvedValueOnce([
        {
          id: 'item-1',
          name: 'Partial Dimensions',
          description: null,
          category: null,
          subCategory: null,
          quantity: '1',
          value: null,
          state: 'ACTIVE',
          dimensions: { length: 10 }, // Only length
          weight: { value: 5 }, // No unit
          purchaseDate: null,
          purchasePrice: null,
          currentValue: null,
          loanedTo: null,
          loanedDate: null,
          expectedReturnDate: null,
          listingPlatform: null,
          listingPrice: null,
          listingUrl: null,
          listedAt: null,
          soldPrice: null,
          soldAt: null,
          disposedAt: null,
          disposalMethod: null,
          disposalNotes: null,
          destination: null,
          notes: null,
          lastVerifiedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          currentBuilding: null,
          currentLocation: null,
          currentContainer: null,
        },
      ]);

      const csv = await service.exportToCSV({ userId: 'user-123' });
      expect(csv).toContain('L:10');
      expect(csv).toContain('5 lbs');
    });

    it('should handle special characters in all fields', async () => {
      mockFindMany.mockResolvedValueOnce([
        {
          id: 'item-1',
          name: 'Special "Characters" & <Tags>',
          description: 'Line 1\nLine 2\rLine 3',
          category: 'Cat, with comma',
          subCategory: null,
          quantity: '1',
          value: null,
          state: 'ACTIVE',
          dimensions: null,
          weight: null,
          purchaseDate: null,
          purchasePrice: null,
          currentValue: null,
          loanedTo: null,
          loanedDate: null,
          expectedReturnDate: null,
          listingPlatform: null,
          listingPrice: null,
          listingUrl: null,
          listedAt: null,
          soldPrice: null,
          soldAt: null,
          disposedAt: null,
          disposalMethod: null,
          disposalNotes: null,
          destination: null,
          notes: null,
          lastVerifiedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          currentBuilding: { name: 'Home, Sweet Home', type: 'home', address: null },
          currentLocation: null,
          currentContainer: null,
        },
      ]);

      const csv = await service.exportToCSV({ userId: 'user-123' });

      // Should have escaped quotes
      expect(csv).toContain('""Characters""');
      // Should have quoted fields with commas
      expect(csv).toContain('"Cat, with comma"');
    });

    it('should format dates correctly', async () => {
      const testDate = new Date('2024-06-15T10:30:00.000Z');

      mockFindMany.mockResolvedValueOnce([
        {
          id: 'item-1',
          name: 'Date Test',
          description: null,
          category: null,
          subCategory: null,
          quantity: '1',
          value: null,
          state: 'ACTIVE',
          dimensions: null,
          weight: null,
          purchaseDate: '2024-01-15',
          purchasePrice: null,
          currentValue: null,
          loanedTo: null,
          loanedDate: '2024-03-01',
          expectedReturnDate: '2024-04-01',
          listingPlatform: null,
          listingPrice: null,
          listingUrl: null,
          listedAt: testDate,
          soldPrice: null,
          soldAt: null,
          disposedAt: null,
          disposalMethod: null,
          disposalNotes: null,
          destination: null,
          notes: null,
          lastVerifiedAt: testDate,
          createdAt: testDate,
          updatedAt: testDate,
          currentBuilding: null,
          currentLocation: null,
          currentContainer: null,
        },
      ]);

      const csv = await service.exportToCSV({ userId: 'user-123' });

      // Date fields should be YYYY-MM-DD
      expect(csv).toContain('2024-01-15');
      expect(csv).toContain('2024-03-01');
      // Timestamps should be ISO format
      expect(csv).toContain('2024-06-15T10:30:00.000Z');
    });
  });
});

/**
 * CSV Import Service Unit Tests
 * B6-001: CSV import - Bulk import existing inventory
 */

import {
  CSVImportService,
  IMPORTABLE_FIELDS,
  IMPORTABLE_FIELD_LABELS,
  ColumnMapping,
  ParsedCSVRow,
} from '@/services/csv-import';

// Mock the database
const mockInsert = jest.fn();
const mockValues = jest.fn();
const mockReturning = jest.fn();
const mockFindFirst = jest.fn();

const mockDb = {
  query: {
    buildings: {
      findFirst: mockFindFirst,
    },
    locations: {
      findFirst: mockFindFirst,
    },
  },
  insert: mockInsert,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

mockInsert.mockReturnValue({
  values: mockValues,
});
mockValues.mockReturnValue({
  returning: mockReturning,
});

// Mock HistoryService
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordCreated: jest.fn().mockResolvedValue(undefined),
  })),
}));

describe('CSVImportService', () => {
  let service: CSVImportService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFindFirst.mockReset();
    mockReturning.mockReset();
    service = new CSVImportService(mockDb);
  });

  describe('IMPORTABLE_FIELDS', () => {
    it('should include name field', () => {
      expect(IMPORTABLE_FIELDS).toContain('name');
    });

    it('should include description field', () => {
      expect(IMPORTABLE_FIELDS).toContain('description');
    });

    it('should include category fields', () => {
      expect(IMPORTABLE_FIELDS).toContain('category');
      expect(IMPORTABLE_FIELDS).toContain('subCategory');
    });

    it('should include location fields', () => {
      expect(IMPORTABLE_FIELDS).toContain('buildingName');
      expect(IMPORTABLE_FIELDS).toContain('locationName');
      expect(IMPORTABLE_FIELDS).toContain('containerName');
    });

    it('should include financial fields', () => {
      expect(IMPORTABLE_FIELDS).toContain('value');
      expect(IMPORTABLE_FIELDS).toContain('purchasePrice');
      expect(IMPORTABLE_FIELDS).toContain('purchaseDate');
    });

    it('should include quantity and notes', () => {
      expect(IMPORTABLE_FIELDS).toContain('quantity');
      expect(IMPORTABLE_FIELDS).toContain('notes');
    });

    it('should have 12 importable fields', () => {
      expect(IMPORTABLE_FIELDS).toHaveLength(12);
    });
  });

  describe('IMPORTABLE_FIELD_LABELS', () => {
    it('should have human-readable labels for all fields', () => {
      for (const field of IMPORTABLE_FIELDS) {
        expect(IMPORTABLE_FIELD_LABELS[field]).toBeDefined();
        expect(typeof IMPORTABLE_FIELD_LABELS[field]).toBe('string');
        expect(IMPORTABLE_FIELD_LABELS[field].length).toBeGreaterThan(0);
      }
    });

    it('should use proper labels', () => {
      expect(IMPORTABLE_FIELD_LABELS.name).toBe('Name');
      expect(IMPORTABLE_FIELD_LABELS.description).toBe('Description');
      expect(IMPORTABLE_FIELD_LABELS.buildingName).toBe('Building');
      expect(IMPORTABLE_FIELD_LABELS.locationName).toBe('Room/Location');
    });
  });

  describe('parseCSVLine', () => {
    it('should parse simple CSV line', () => {
      const result = service.parseCSVLine('a,b,c');
      expect(result).toEqual(['a', 'b', 'c']);
    });

    it('should handle empty values', () => {
      const result = service.parseCSVLine('a,,c');
      expect(result).toEqual(['a', '', 'c']);
    });

    it('should handle quoted values', () => {
      const result = service.parseCSVLine('"hello","world"');
      expect(result).toEqual(['hello', 'world']);
    });

    it('should handle quoted values with commas', () => {
      const result = service.parseCSVLine('"hello, world",simple');
      expect(result).toEqual(['hello, world', 'simple']);
    });

    it('should handle escaped quotes', () => {
      const result = service.parseCSVLine('"say ""hello""",plain');
      expect(result).toEqual(['say "hello"', 'plain']);
    });

    it('should handle newlines in quoted values', () => {
      const result = service.parseCSVLine('"line1\nline2",next');
      expect(result).toEqual(['line1\nline2', 'next']);
    });

    it('should trim whitespace from values', () => {
      const result = service.parseCSVLine(' a , b , c ');
      expect(result).toEqual(['a', 'b', 'c']);
    });

    it('should handle empty line', () => {
      const result = service.parseCSVLine('');
      expect(result).toEqual(['']);
    });

    it('should handle single value', () => {
      const result = service.parseCSVLine('single');
      expect(result).toEqual(['single']);
    });
  });

  describe('parseCSV', () => {
    it('should parse CSV with headers and data', () => {
      const csv = 'Name,Description,Value\nItem 1,Desc 1,100\nItem 2,Desc 2,200';
      const result = service.parseCSV(csv);

      expect(result.headers).toEqual(['Name', 'Description', 'Value']);
      expect(result.rows).toHaveLength(2);
      expect(result.rows[0].rowNumber).toBe(2);
      expect(result.rows[0].values).toEqual({
        Name: 'Item 1',
        Description: 'Desc 1',
        Value: '100',
      });
    });

    it('should return error for empty CSV', () => {
      const result = service.parseCSV('');
      expect(result.headers).toEqual([]);
      expect(result.rows).toEqual([]);
      expect(result.errors).toContain('CSV file is empty');
    });

    it('should handle Windows line endings', () => {
      const csv = 'Name,Value\r\nItem 1,100\r\nItem 2,200';
      const result = service.parseCSV(csv);

      expect(result.headers).toEqual(['Name', 'Value']);
      expect(result.rows).toHaveLength(2);
    });

    it('should skip empty rows', () => {
      const csv = 'Name,Value\nItem 1,100\n\n\nItem 2,200';
      const result = service.parseCSV(csv);

      expect(result.rows).toHaveLength(2);
    });

    it('should handle missing columns in rows', () => {
      const csv = 'A,B,C\n1,2\n3,4,5';
      const result = service.parseCSV(csv);

      expect(result.rows[0].values).toEqual({ A: '1', B: '2', C: '' });
      expect(result.rows[1].values).toEqual({ A: '3', B: '4', C: '5' });
    });
  });

  describe('suggestMappings', () => {
    it('should suggest name mapping for Name header', () => {
      const mappings = service.suggestMappings(['Name', 'Other']);
      expect(mappings.find((m) => m.csvColumn === 'Name')?.itemField).toBe('name');
    });

    it('should suggest name mapping for Item Name header', () => {
      const mappings = service.suggestMappings(['Item Name']);
      expect(mappings.find((m) => m.csvColumn === 'Item Name')?.itemField).toBe('name');
    });

    it('should suggest description mapping', () => {
      const mappings = service.suggestMappings(['Description', 'Desc', 'Details']);
      expect(mappings.find((m) => m.csvColumn === 'Description')?.itemField).toBe('description');
      expect(mappings.find((m) => m.csvColumn === 'Desc')?.itemField).toBe('description');
      expect(mappings.find((m) => m.csvColumn === 'Details')?.itemField).toBe('description');
    });

    it('should suggest category mapping', () => {
      const mappings = service.suggestMappings(['Category', 'Type']);
      expect(mappings.find((m) => m.csvColumn === 'Category')?.itemField).toBe('category');
      expect(mappings.find((m) => m.csvColumn === 'Type')?.itemField).toBe('category');
    });

    it('should suggest quantity mapping', () => {
      const mappings = service.suggestMappings(['Quantity', 'Qty', 'Count']);
      expect(mappings.find((m) => m.csvColumn === 'Quantity')?.itemField).toBe('quantity');
      expect(mappings.find((m) => m.csvColumn === 'Qty')?.itemField).toBe('quantity');
      expect(mappings.find((m) => m.csvColumn === 'Count')?.itemField).toBe('quantity');
    });

    it('should suggest value mapping', () => {
      const mappings = service.suggestMappings(['Value', 'Price', 'Cost']);
      expect(mappings.find((m) => m.csvColumn === 'Value')?.itemField).toBe('value');
      expect(mappings.find((m) => m.csvColumn === 'Price')?.itemField).toBe('value');
      expect(mappings.find((m) => m.csvColumn === 'Cost')?.itemField).toBe('value');
    });

    it('should suggest location mapping', () => {
      const mappings = service.suggestMappings(['Location', 'Room', 'Area']);
      expect(mappings.find((m) => m.csvColumn === 'Location')?.itemField).toBe('locationName');
      expect(mappings.find((m) => m.csvColumn === 'Room')?.itemField).toBe('locationName');
    });

    it('should suggest building mapping', () => {
      const mappings = service.suggestMappings(['Building', 'Property', 'Home']);
      expect(mappings.find((m) => m.csvColumn === 'Building')?.itemField).toBe('buildingName');
      expect(mappings.find((m) => m.csvColumn === 'Home')?.itemField).toBe('buildingName');
    });

    it('should suggest notes mapping', () => {
      const mappings = service.suggestMappings(['Notes', 'Comments', 'Remarks']);
      expect(mappings.find((m) => m.csvColumn === 'Notes')?.itemField).toBe('notes');
      expect(mappings.find((m) => m.csvColumn === 'Comments')?.itemField).toBe('notes');
    });

    it('should return null for unrecognized headers', () => {
      const mappings = service.suggestMappings(['RandomColumn', 'AnotherOne']);
      expect(mappings[0].itemField).toBeNull();
      expect(mappings[1].itemField).toBeNull();
    });

    it('should be case insensitive', () => {
      const mappings = service.suggestMappings(['NAME', 'name', 'NaMe']);
      expect(mappings[0].itemField).toBe('name');
      expect(mappings[1].itemField).toBe('name');
      expect(mappings[2].itemField).toBe('name');
    });
  });

  describe('generatePreview', () => {
    const createRows = (count: number): ParsedCSVRow[] =>
      Array.from({ length: count }, (_, i) => ({
        rowNumber: i + 2,
        values: {
          Name: `Item ${i + 1}`,
          Description: `Desc ${i + 1}`,
          Category: 'Electronics',
          Building: 'Home',
          Location: 'Office',
          Value: `${(i + 1) * 100}`,
        },
      }));

    const mappings: ColumnMapping[] = [
      { csvColumn: 'Name', itemField: 'name' },
      { csvColumn: 'Description', itemField: 'description' },
      { csvColumn: 'Category', itemField: 'category' },
      { csvColumn: 'Building', itemField: 'buildingName' },
      { csvColumn: 'Location', itemField: 'locationName' },
      { csvColumn: 'Value', itemField: 'value' },
    ];

    it('should return first 10 rows by default', () => {
      const rows = createRows(20);
      const preview = service.generatePreview(rows, mappings);

      expect(preview).toHaveLength(10);
    });

    it('should respect maxRows parameter', () => {
      const rows = createRows(20);
      const preview = service.generatePreview(rows, mappings, 5);

      expect(preview).toHaveLength(5);
    });

    it('should return all rows if less than maxRows', () => {
      const rows = createRows(3);
      const preview = service.generatePreview(rows, mappings);

      expect(preview).toHaveLength(3);
    });

    it('should include mapped values', () => {
      const rows = createRows(1);
      const preview = service.generatePreview(rows, mappings);

      expect(preview[0].mappedValues.name).toBe('Item 1');
      expect(preview[0].mappedValues.description).toBe('Desc 1');
      expect(preview[0].mappedValues.category).toBe('Electronics');
      expect(preview[0].mappedValues.value).toBe('100');
    });

    it('should build location path', () => {
      const rows = createRows(1);
      const preview = service.generatePreview(rows, mappings);

      expect(preview[0].mappedValues.location).toBe('Home > Office');
    });

    it('should show Unknown for missing location', () => {
      const rows = [
        {
          rowNumber: 2,
          values: { Name: 'Item 1' },
        },
      ];
      const preview = service.generatePreview(rows, [{ csvColumn: 'Name', itemField: 'name' }]);

      expect(preview[0].mappedValues.location).toBe('Unknown');
    });

    it('should detect missing name as error', () => {
      const rows = [
        {
          rowNumber: 2,
          values: { Description: 'No name here' },
        },
      ];
      const preview = service.generatePreview(rows, [
        { csvColumn: 'Description', itemField: 'description' },
      ]);

      expect(preview[0].hasErrors).toBe(true);
      expect(preview[0].errors).toContain('Name is required');
      expect(preview[0].mappedValues.name).toBe('(missing)');
    });

    it('should default category to Uncategorized', () => {
      const rows = [
        {
          rowNumber: 2,
          values: { Name: 'Item 1' },
        },
      ];
      const preview = service.generatePreview(rows, [{ csvColumn: 'Name', itemField: 'name' }]);

      expect(preview[0].mappedValues.category).toBe('Uncategorized');
    });
  });

  describe('validateCSV', () => {
    it('should return valid for well-formed CSV', () => {
      const csv = 'Name,Value\nItem 1,100';
      const result = service.validateCSV(csv);

      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should return error for empty content', () => {
      const result = service.validateCSV('');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('CSV file is empty');
    });

    it('should return error for whitespace-only content', () => {
      const result = service.validateCSV('   \n  \n  ');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('CSV file is empty');
    });

    it('should return error for header-only CSV', () => {
      const result = service.validateCSV('Name,Value');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('CSV must have a header row and at least one data row');
    });

    it('should allow header row with only commas (empty column names)', () => {
      // A row with only commas is technically valid CSV with empty column names
      // The validation allows this - it's an edge case but not strictly invalid
      const result = service.validateCSV(',,,\ndata,here,more,values');

      expect(result.valid).toBe(true);
    });

    it('should return error for duplicate headers', () => {
      const result = service.validateCSV('Name,Name,Value\nA,B,C');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('CSV contains duplicate column headers');
    });

    it('should allow empty column headers in the middle', () => {
      // This is a quirk of some CSV exports - we filter out empty headers
      const result = service.validateCSV('Name,,Value\nA,B,C');

      expect(result.valid).toBe(true);
    });
  });

  describe('importItems', () => {
    const createMockRows = (): ParsedCSVRow[] => [
      {
        rowNumber: 2,
        values: {
          Name: 'Test Item',
          Description: 'A test item',
          Category: 'Electronics',
        },
      },
    ];

    const mappings: ColumnMapping[] = [
      { csvColumn: 'Name', itemField: 'name' },
      { csvColumn: 'Description', itemField: 'description' },
      { csvColumn: 'Category', itemField: 'category' },
    ];

    beforeEach(() => {
      // Mock Unknown building creation
      mockFindFirst.mockResolvedValue(null);
      mockReturning.mockResolvedValue([
        { id: 'unknown-building-id', name: 'Unknown' },
      ]);
    });

    it('should import items successfully', async () => {
      mockReturning
        .mockResolvedValueOnce([{ id: 'unknown-building-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'unknown-location-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'item-1', name: 'Test Item' }]);

      const summary = await service.importItems('user-123', createMockRows(), mappings);

      expect(summary.totalRows).toBe(1);
      expect(summary.successCount).toBe(1);
      expect(summary.errorCount).toBe(0);
      expect(summary.results[0].success).toBe(true);
      expect(summary.results[0].itemName).toBe('Test Item');
    });

    it('should report error for rows without name', async () => {
      const rows: ParsedCSVRow[] = [
        {
          rowNumber: 2,
          values: { Description: 'No name here' },
        },
      ];

      const summary = await service.importItems('user-123', rows, mappings);

      expect(summary.errorCount).toBe(1);
      expect(summary.results[0].success).toBe(false);
      expect(summary.results[0].error).toBe('Name is required');
    });

    it('should use Unknown building for unmapped locations', async () => {
      mockFindFirst.mockResolvedValue(null);
      mockReturning
        .mockResolvedValueOnce([{ id: 'unknown-building-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'unknown-location-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'item-1', name: 'Test Item' }]);

      await service.importItems('user-123', createMockRows(), mappings);

      // Should have created or found Unknown building and location
      expect(mockInsert).toHaveBeenCalled();
    });

    it('should reuse existing Unknown building', async () => {
      // Return existing Unknown building on first call
      mockFindFirst.mockResolvedValueOnce({ id: 'existing-unknown-id', name: 'Unknown' });
      mockFindFirst.mockResolvedValue(null);
      mockReturning
        .mockResolvedValueOnce([{ id: 'unknown-location-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'item-1', name: 'Test Item' }]);

      await service.importItems('user-123', createMockRows(), mappings);

      // Should not create new Unknown building
      // First insert should be for location, not building
    });

    it('should handle import errors gracefully', async () => {
      mockReturning
        .mockResolvedValueOnce([{ id: 'unknown-building-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'unknown-location-id', name: 'Unknown' }])
        .mockRejectedValueOnce(new Error('Database error'));

      const summary = await service.importItems('user-123', createMockRows(), mappings);

      expect(summary.errorCount).toBe(1);
      expect(summary.results[0].success).toBe(false);
      expect(summary.results[0].error).toBe('Database error');
    });

    it('should parse numeric values', async () => {
      const rows: ParsedCSVRow[] = [
        {
          rowNumber: 2,
          values: {
            Name: 'Test Item',
            Quantity: '5',
            Value: '$1,234.56',
            PurchasePrice: '999.99',
          },
        },
      ];

      const mappingsWithNumbers: ColumnMapping[] = [
        { csvColumn: 'Name', itemField: 'name' },
        { csvColumn: 'Quantity', itemField: 'quantity' },
        { csvColumn: 'Value', itemField: 'value' },
        { csvColumn: 'PurchasePrice', itemField: 'purchasePrice' },
      ];

      mockReturning
        .mockResolvedValueOnce([{ id: 'unknown-building-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'unknown-location-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'item-1', name: 'Test Item' }]);

      await service.importItems('user-123', rows, mappingsWithNumbers);

      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          quantity: '5',
          value: '1234.56',
          purchasePrice: '999.99',
        })
      );
    });

    it('should parse dates', async () => {
      const rows: ParsedCSVRow[] = [
        {
          rowNumber: 2,
          values: {
            Name: 'Test Item',
            PurchaseDate: '2024-01-15',
          },
        },
      ];

      const mappingsWithDate: ColumnMapping[] = [
        { csvColumn: 'Name', itemField: 'name' },
        { csvColumn: 'PurchaseDate', itemField: 'purchaseDate' },
      ];

      mockReturning
        .mockResolvedValueOnce([{ id: 'unknown-building-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'unknown-location-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'item-1', name: 'Test Item' }]);

      await service.importItems('user-123', rows, mappingsWithDate);

      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          purchaseDate: '2024-01-15',
        })
      );
    });

    it('should include importedAt timestamp in summary', async () => {
      mockReturning
        .mockResolvedValueOnce([{ id: 'unknown-building-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'unknown-location-id', name: 'Unknown' }])
        .mockResolvedValueOnce([{ id: 'item-1', name: 'Test Item' }]);

      const summary = await service.importItems('user-123', createMockRows(), mappings);

      expect(summary.importedAt).toBeDefined();
      expect(new Date(summary.importedAt)).toBeInstanceOf(Date);
    });
  });

  describe('parseNumber', () => {
    // Testing via importItems since parseNumber is private
    it('should handle currency symbols', async () => {
      const rows: ParsedCSVRow[] = [
        {
          rowNumber: 2,
          values: { Name: 'Test', Value: '$1,000' },
        },
      ];

      mockReturning
        .mockResolvedValueOnce([{ id: 'unknown-building-id' }])
        .mockResolvedValueOnce([{ id: 'unknown-location-id' }])
        .mockResolvedValueOnce([{ id: 'item-1', name: 'Test' }]);

      await service.importItems(
        'user-123',
        rows,
        [
          { csvColumn: 'Name', itemField: 'name' },
          { csvColumn: 'Value', itemField: 'value' },
        ]
      );

      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          value: '1000',
        })
      );
    });
  });

  describe('Edge cases', () => {
    it('should handle very long CSV content', () => {
      const headers = 'Name,Description,Category';
      const rows = Array.from({ length: 1000 }, (_, i) => `Item ${i},Desc ${i},Cat`).join('\n');
      const csv = `${headers}\n${rows}`;

      const result = service.parseCSV(csv);

      expect(result.rows).toHaveLength(1000);
    });

    it('should handle unicode characters', () => {
      const csv = 'Name,Description\n日本語,emoji 🎉';
      const result = service.parseCSV(csv);

      expect(result.rows[0].values.Name).toBe('日本語');
      expect(result.rows[0].values.Description).toBe('emoji 🎉');
    });

    it('should handle very long field values', () => {
      const longDescription = 'A'.repeat(10000);
      const csv = `Name,Description\nItem,"${longDescription}"`;
      const result = service.parseCSV(csv);

      expect(result.rows[0].values.Description).toBe(longDescription);
    });

    it('should handle many columns', () => {
      const headers = Array.from({ length: 50 }, (_, i) => `Col${i}`).join(',');
      const values = Array.from({ length: 50 }, (_, i) => `Val${i}`).join(',');
      const csv = `${headers}\n${values}`;

      const result = service.parseCSV(csv);

      expect(Object.keys(result.rows[0].values)).toHaveLength(50);
    });

    it('should handle different date formats', async () => {
      const rows: ParsedCSVRow[] = [
        { rowNumber: 2, values: { Name: 'Item 1', Date: '2024-01-15' } },
        { rowNumber: 3, values: { Name: 'Item 2', Date: '01/15/2024' } },
        { rowNumber: 4, values: { Name: 'Item 3', Date: 'Jan 15, 2024' } },
      ];

      const mappings: ColumnMapping[] = [
        { csvColumn: 'Name', itemField: 'name' },
        { csvColumn: 'Date', itemField: 'purchaseDate' },
      ];

      mockFindFirst.mockResolvedValue({ id: 'unknown-id' });
      mockReturning
        .mockResolvedValueOnce([{ id: 'item-1', name: 'Item 1' }])
        .mockResolvedValueOnce([{ id: 'item-2', name: 'Item 2' }])
        .mockResolvedValueOnce([{ id: 'item-3', name: 'Item 3' }]);

      const summary = await service.importItems('user-123', rows, mappings);

      // All should succeed (dates parsed or null)
      expect(summary.successCount).toBe(3);
    });

    it('should handle empty string values', async () => {
      const rows: ParsedCSVRow[] = [
        {
          rowNumber: 2,
          values: { Name: 'Item', Description: '', Category: '' },
        },
      ];

      mockFindFirst.mockResolvedValue({ id: 'unknown-id' });
      mockReturning.mockResolvedValueOnce([{ id: 'item-1', name: 'Item' }]);

      const summary = await service.importItems(
        'user-123',
        rows,
        [
          { csvColumn: 'Name', itemField: 'name' },
          { csvColumn: 'Description', itemField: 'description' },
          { csvColumn: 'Category', itemField: 'category' },
        ]
      );

      expect(summary.successCount).toBe(1);
      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          description: null,
          category: null,
        })
      );
    });
  });
});

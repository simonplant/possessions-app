import { Database } from '@/db/client';
import { items } from '@/db/schema';
import { eq, count, and, gte, lte, SQL } from 'drizzle-orm';

/**
 * CSV Field definitions for export
 */
export interface CSVExportOptions {
  userId: string;
  scope?: 'all' | 'building' | 'category';
  buildingId?: string;
  category?: string;
  dateFrom?: string;
  dateTo?: string;
}

/**
 * CSV row data structure representing a fully denormalized item
 */
export interface CSVItemRow {
  // Basic item info
  id: string;
  name: string;
  description: string;
  category: string;
  subCategory: string;
  quantity: string;
  value: string;
  state: string;

  // Location hierarchy as path string
  locationPath: string;
  buildingName: string;
  buildingType: string;
  buildingAddress: string;
  locationName: string;
  locationType: string;

  // Container relationship
  containerName: string;
  containerType: string;

  // Physical attributes
  dimensions: string;
  weight: string;

  // Financial tracking
  purchaseDate: string;
  purchasePrice: string;
  currentValue: string;

  // Loan tracking
  loanedTo: string;
  loanedDate: string;
  expectedReturnDate: string;

  // Selling tracking
  listingPlatform: string;
  listingPrice: string;
  listingUrl: string;
  listedAt: string;
  soldPrice: string;
  soldAt: string;

  // Disposal tracking
  disposedAt: string;
  disposalMethod: string;
  disposalNotes: string;

  // General
  destination: string;
  notes: string;
  lastVerifiedAt: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * CSV column headers in order
 */
export const CSV_HEADERS: (keyof CSVItemRow)[] = [
  'id',
  'name',
  'description',
  'category',
  'subCategory',
  'quantity',
  'value',
  'state',
  'locationPath',
  'buildingName',
  'buildingType',
  'buildingAddress',
  'locationName',
  'locationType',
  'containerName',
  'containerType',
  'dimensions',
  'weight',
  'purchaseDate',
  'purchasePrice',
  'currentValue',
  'loanedTo',
  'loanedDate',
  'expectedReturnDate',
  'listingPlatform',
  'listingPrice',
  'listingUrl',
  'listedAt',
  'soldPrice',
  'soldAt',
  'disposedAt',
  'disposalMethod',
  'disposalNotes',
  'destination',
  'notes',
  'lastVerifiedAt',
  'createdAt',
  'updatedAt',
];

/**
 * Human-readable header labels
 */
export const CSV_HEADER_LABELS: Record<keyof CSVItemRow, string> = {
  id: 'ID',
  name: 'Name',
  description: 'Description',
  category: 'Category',
  subCategory: 'Sub-Category',
  quantity: 'Quantity',
  value: 'Value',
  state: 'Status',
  locationPath: 'Location Path',
  buildingName: 'Building',
  buildingType: 'Building Type',
  buildingAddress: 'Address',
  locationName: 'Room/Location',
  locationType: 'Location Type',
  containerName: 'Container',
  containerType: 'Container Type',
  dimensions: 'Dimensions',
  weight: 'Weight',
  purchaseDate: 'Purchase Date',
  purchasePrice: 'Purchase Price',
  currentValue: 'Current Value',
  loanedTo: 'Loaned To',
  loanedDate: 'Loaned Date',
  expectedReturnDate: 'Expected Return',
  listingPlatform: 'Listing Platform',
  listingPrice: 'Listing Price',
  listingUrl: 'Listing URL',
  listedAt: 'Listed At',
  soldPrice: 'Sold Price',
  soldAt: 'Sold At',
  disposedAt: 'Disposed At',
  disposalMethod: 'Disposal Method',
  disposalNotes: 'Disposal Notes',
  destination: 'Destination',
  notes: 'Notes',
  lastVerifiedAt: 'Last Verified',
  createdAt: 'Created At',
  updatedAt: 'Updated At',
};

/**
 * Export progress callback for large exports
 */
export type ExportProgressCallback = (progress: {
  current: number;
  total: number;
  percentage: number;
}) => void;

/**
 * Export Service
 *
 * Provides CSV export functionality for inventory data.
 * Handles large inventories efficiently through streaming.
 */
export class ExportService {
  constructor(private db: Database) {}

  /**
   * Build filter conditions from export options
   */
  private buildFilterConditions(options: CSVExportOptions): SQL[] {
    const { userId, scope, buildingId, category, dateFrom, dateTo } = options;
    const conditions: SQL[] = [eq(items.userId, userId)];

    if (scope === 'building' && buildingId) {
      conditions.push(eq(items.currentBuildingId, buildingId));
    }

    if (scope === 'category' && category) {
      conditions.push(eq(items.category, category));
    }

    if (dateFrom) {
      conditions.push(gte(items.createdAt, new Date(dateFrom)));
    }

    if (dateTo) {
      // Add one day to include the end date fully
      const endDate = new Date(dateTo);
      endDate.setDate(endDate.getDate() + 1);
      conditions.push(lte(items.createdAt, endDate));
    }

    return conditions;
  }

  /**
   * Get total item count for a user (for progress tracking)
   * Options param reserved for future scope filtering (building, category)
   */
  async getItemCount(userId: string): Promise<number> {
    const result = await this.db
      .select({ count: count() })
      .from(items)
      .where(eq(items.userId, userId));

    return result[0]?.count ?? 0;
  }

  /**
   * Format a value for CSV output, escaping quotes and handling special characters
   */
  private escapeCSVValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }

    const stringValue = String(value);

    // If contains comma, newline, or quote, wrap in quotes and escape internal quotes
    if (stringValue.includes(',') || stringValue.includes('\n') || stringValue.includes('"')) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }

    return stringValue;
  }

  /**
   * Format dimensions object to string
   */
  private formatDimensions(
    dimensions: { length?: number; width?: number; height?: number; unit?: string } | null
  ): string {
    if (!dimensions) return '';
    const { length, width, height, unit = 'in' } = dimensions;
    const parts = [];
    if (length) parts.push(`L:${length}`);
    if (width) parts.push(`W:${width}`);
    if (height) parts.push(`H:${height}`);
    return parts.length > 0 ? `${parts.join(' x ')} ${unit}` : '';
  }

  /**
   * Format weight object to string
   */
  private formatWeight(weight: { value?: number; unit?: string } | null): string {
    if (!weight || !weight.value) return '';
    return `${weight.value} ${weight.unit || 'lbs'}`;
  }

  /**
   * Format date to ISO date string
   */
  private formatDate(date: Date | string | null): string {
    if (!date) return '';
    const d = date instanceof Date ? date : new Date(date);
    return d.toISOString().split('T')[0];
  }

  /**
   * Format timestamp to full ISO string
   */
  private formatTimestamp(timestamp: Date | string | null): string {
    if (!timestamp) return '';
    const d = timestamp instanceof Date ? timestamp : new Date(timestamp);
    return d.toISOString();
  }

  /**
   * Build location path string from hierarchy
   */
  private buildLocationPath(
    building: { name: string; type: string } | null,
    location: { name: string } | null,
    container: { name: string } | null
  ): string {
    const parts: string[] = [];
    if (building) parts.push(building.name);
    if (location) parts.push(location.name);
    if (container) parts.push(`[${container.name}]`);
    return parts.join(' > ');
  }

  /**
   * Transform a database item into a CSV row
   */
  private transformItemToRow(item: {
    id: string;
    name: string;
    description: string | null;
    category: string | null;
    subCategory: string | null;
    quantity: string | null;
    value: string | null;
    state: string;
    dimensions: { length?: number; width?: number; height?: number; unit?: string } | null;
    weight: { value?: number; unit?: string } | null;
    purchaseDate: string | null;
    purchasePrice: string | null;
    currentValue: string | null;
    loanedTo: string | null;
    loanedDate: string | null;
    expectedReturnDate: string | null;
    listingPlatform: string | null;
    listingPrice: string | null;
    listingUrl: string | null;
    listedAt: Date | null;
    soldPrice: string | null;
    soldAt: Date | null;
    disposedAt: Date | null;
    disposalMethod: string | null;
    disposalNotes: string | null;
    destination: string | null;
    notes: string | null;
    lastVerifiedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    currentBuilding: { name: string; type: string; address: string | null } | null;
    currentLocation: { name: string; type: string | null } | null;
    currentContainer: { name: string; type: string | null } | null;
  }): CSVItemRow {
    return {
      id: item.id,
      name: item.name,
      description: item.description || '',
      category: item.category || '',
      subCategory: item.subCategory || '',
      quantity: item.quantity || '1',
      value: item.value || '',
      state: item.state,
      locationPath: this.buildLocationPath(
        item.currentBuilding,
        item.currentLocation,
        item.currentContainer
      ),
      buildingName: item.currentBuilding?.name || '',
      buildingType: item.currentBuilding?.type || '',
      buildingAddress: item.currentBuilding?.address || '',
      locationName: item.currentLocation?.name || '',
      locationType: item.currentLocation?.type || '',
      containerName: item.currentContainer?.name || '',
      containerType: item.currentContainer?.type || '',
      dimensions: this.formatDimensions(item.dimensions),
      weight: this.formatWeight(item.weight),
      purchaseDate: this.formatDate(item.purchaseDate),
      purchasePrice: item.purchasePrice || '',
      currentValue: item.currentValue || '',
      loanedTo: item.loanedTo || '',
      loanedDate: this.formatDate(item.loanedDate),
      expectedReturnDate: this.formatDate(item.expectedReturnDate),
      listingPlatform: item.listingPlatform || '',
      listingPrice: item.listingPrice || '',
      listingUrl: item.listingUrl || '',
      listedAt: this.formatTimestamp(item.listedAt),
      soldPrice: item.soldPrice || '',
      soldAt: this.formatTimestamp(item.soldAt),
      disposedAt: this.formatTimestamp(item.disposedAt),
      disposalMethod: item.disposalMethod || '',
      disposalNotes: item.disposalNotes || '',
      destination: item.destination || '',
      notes: item.notes || '',
      lastVerifiedAt: this.formatTimestamp(item.lastVerifiedAt),
      createdAt: this.formatTimestamp(item.createdAt),
      updatedAt: this.formatTimestamp(item.updatedAt),
    };
  }

  /**
   * Convert a row to CSV line
   */
  private rowToCSVLine(row: CSVItemRow): string {
    return CSV_HEADERS.map((header) => this.escapeCSVValue(row[header])).join(',');
  }

  /**
   * Generate CSV header line
   */
  getCSVHeaderLine(): string {
    return CSV_HEADERS.map((header) => this.escapeCSVValue(CSV_HEADER_LABELS[header])).join(',');
  }

  /**
   * Export items to CSV format
   * For large exports, use exportToCSVStream instead
   */
  async exportToCSV(options: CSVExportOptions): Promise<string> {
    // Build filter conditions from options
    const conditions = this.buildFilterConditions(options);

    // Fetch items with relationships, applying filters
    const userItems = await this.db.query.items.findMany({
      where: and(...conditions),
      with: {
        currentBuilding: true,
        currentLocation: true,
        currentContainer: true,
      },
      orderBy: (items, { asc }) => [asc(items.name)],
    });

    // Build CSV
    const lines: string[] = [this.getCSVHeaderLine()];

    for (const item of userItems) {
      const row = this.transformItemToRow(item as Parameters<typeof this.transformItemToRow>[0]);
      lines.push(this.rowToCSVLine(row));
    }

    return lines.join('\n');
  }

  /**
   * Export items to CSV with streaming support for large inventories
   * Yields chunks of CSV data for efficient memory usage
   */
  async *exportToCSVStream(
    options: CSVExportOptions,
    batchSize: number = 500
  ): AsyncGenerator<{ chunk: string; progress: { current: number; total: number } }> {
    const { userId } = options;

    // Get total count for progress tracking
    const totalCount = await this.getItemCount(userId);

    // Yield header first
    yield {
      chunk: this.getCSVHeaderLine() + '\n',
      progress: { current: 0, total: totalCount },
    };

    // Fetch and process items in batches
    let offset = 0;
    let processedCount = 0;

    while (true) {
      const batch = await this.db.query.items.findMany({
        where: eq(items.userId, userId),
        with: {
          currentBuilding: true,
          currentLocation: true,
          currentContainer: true,
        },
        orderBy: (items, { asc }) => [asc(items.name)],
        limit: batchSize,
        offset: offset,
      });

      if (batch.length === 0) break;

      const lines: string[] = [];
      for (const item of batch) {
        const row = this.transformItemToRow(item as Parameters<typeof this.transformItemToRow>[0]);
        lines.push(this.rowToCSVLine(row));
      }

      processedCount += batch.length;

      yield {
        chunk: lines.join('\n') + '\n',
        progress: { current: processedCount, total: totalCount },
      };

      offset += batchSize;

      // If we got fewer items than batch size, we're done
      if (batch.length < batchSize) break;
    }
  }

  /**
   * Validate exported CSV format
   * Useful for testing
   */
  validateCSVFormat(csv: string): {
    valid: boolean;
    rowCount: number;
    columnCount: number;
    errors: string[];
  } {
    const errors: string[] = [];
    const lines = csv.split('\n').filter((line) => line.trim().length > 0);

    if (lines.length === 0) {
      return { valid: false, rowCount: 0, columnCount: 0, errors: ['CSV is empty'] };
    }

    // Parse header
    const headerLine = lines[0];
    const expectedColumnCount = CSV_HEADERS.length;

    // Count columns in header (accounting for quoted values)
    const headerColumns = this.parseCSVLine(headerLine);
    const actualColumnCount = headerColumns.length;

    if (actualColumnCount !== expectedColumnCount) {
      errors.push(
        `Header has ${actualColumnCount} columns, expected ${expectedColumnCount}`
      );
    }

    // Validate each row has correct column count
    for (let i = 1; i < lines.length; i++) {
      const rowColumns = this.parseCSVLine(lines[i]);
      if (rowColumns.length !== actualColumnCount) {
        errors.push(
          `Row ${i + 1} has ${rowColumns.length} columns, expected ${actualColumnCount}`
        );
      }
    }

    return {
      valid: errors.length === 0,
      rowCount: lines.length - 1, // Exclude header
      columnCount: actualColumnCount,
      errors,
    };
  }

  /**
   * Parse a CSV line respecting quoted values
   */
  private parseCSVLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (inQuotes) {
        if (char === '"') {
          // Check for escaped quote
          if (line[i + 1] === '"') {
            current += '"';
            i++; // Skip next quote
          } else {
            inQuotes = false;
          }
        } else {
          current += char;
        }
      } else {
        if (char === '"') {
          inQuotes = true;
        } else if (char === ',') {
          result.push(current);
          current = '';
        } else {
          current += char;
        }
      }
    }

    result.push(current);
    return result;
  }
}

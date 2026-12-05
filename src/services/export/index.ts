import { Database } from '@/db/client';
import { items, type Area, type Container, type Item, type Location } from '@/db/schema';
import { eq, count, and, gte, lte, isNull, SQL } from 'drizzle-orm';

export interface CSVExportOptions {
  userId: string;
  scope?: 'all' | 'location' | 'category';
  locationId?: string;
  category?: string;
  dateFrom?: string;
  dateTo?: string;
}

/** One live item, denormalized with its place. */
export interface CSVItemRow {
  id: string;
  name: string;
  description: string;
  category: string;
  quantity: string;
  value: string;
  state: string;
  stateNote: string;
  counterparty: string;
  dueDate: string;
  locationPath: string;
  locationName: string;
  locationAddress: string;
  areaName: string;
  containerName: string;
  containerLabel: string;
  purchaseDate: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const CSV_HEADERS: (keyof CSVItemRow)[] = [
  'id',
  'name',
  'description',
  'category',
  'quantity',
  'value',
  'state',
  'stateNote',
  'counterparty',
  'dueDate',
  'locationPath',
  'locationName',
  'locationAddress',
  'areaName',
  'containerName',
  'containerLabel',
  'purchaseDate',
  'notes',
  'createdAt',
  'updatedAt',
];

export const CSV_HEADER_LABELS: Record<keyof CSVItemRow, string> = {
  id: 'ID',
  name: 'Name',
  description: 'Description',
  category: 'Category',
  quantity: 'Quantity',
  value: 'Value',
  state: 'Status',
  stateNote: 'Status Note',
  counterparty: 'Counterparty',
  dueDate: 'Due Date',
  locationPath: 'Location Path',
  locationName: 'Location',
  locationAddress: 'Address',
  areaName: 'Room/Area',
  containerName: 'Container',
  containerLabel: 'Container Label',
  purchaseDate: 'Purchase Date',
  notes: 'Notes',
  createdAt: 'Created At',
  updatedAt: 'Updated At',
};

export type ExportProgressCallback = (progress: {
  current: number;
  total: number;
  percentage: number;
}) => void;

type ItemWithPlace = Item & {
  currentLocation: Location | null;
  currentArea: Area | null;
  currentContainer: Container | null;
};

const WITH_PLACE = { currentLocation: true, currentArea: true, currentContainer: true } as const;

/** CSV export of a user's live items. */
export class ExportService {
  constructor(private db: Database) {}

  private buildFilterConditions(options: CSVExportOptions): SQL[] {
    const { userId, scope, locationId, category, dateFrom, dateTo } = options;
    const conditions: SQL[] = [eq(items.userId, userId), isNull(items.deletedAt)];
    if (scope === 'location' && locationId) {
      conditions.push(eq(items.currentLocationId, locationId));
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

  async getItemCount(userId: string): Promise<number> {
    const result = await this.db
      .select({ count: count() })
      .from(items)
      .where(and(eq(items.userId, userId), isNull(items.deletedAt)));
    return result[0]?.count ?? 0;
  }

  private escapeCSVValue(value: unknown): string {
    if (value === null || value === undefined) return '';
    const stringValue = String(value);
    if (stringValue.includes(',') || stringValue.includes('\n') || stringValue.includes('"')) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }
    return stringValue;
  }

  private formatTimestamp(timestamp: Date | string | null): string {
    if (!timestamp) return '';
    const d = timestamp instanceof Date ? timestamp : new Date(timestamp);
    return d.toISOString();
  }

  /** A deleted place is not shown in a live item's path. */
  private live<T extends { deletedAt: Date | null }>(p: T | null): T | null {
    return p && !p.deletedAt ? p : null;
  }

  private transformItemToRow(item: ItemWithPlace): CSVItemRow {
    const location = this.live(item.currentLocation);
    const area = this.live(item.currentArea);
    const container = this.live(item.currentContainer);
    return {
      id: item.id,
      name: item.name,
      description: item.description || '',
      category: item.category || '',
      quantity: String(item.quantity),
      value: item.value || '',
      state: item.state,
      stateNote: item.stateNote || '',
      counterparty: item.counterparty || '',
      dueDate: item.dueDate || '',
      locationPath: [location?.name, area?.name, container?.name].filter(Boolean).join(' › '),
      locationName: location?.name || '',
      locationAddress: location?.address || '',
      areaName: area?.name || '',
      containerName: container?.name || '',
      containerLabel: container?.label || '',
      purchaseDate: item.purchaseDate || '',
      notes: item.notes || '',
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
      with: WITH_PLACE,
      orderBy: (items, { asc }) => [asc(items.name)],
    });

    // Build CSV
    const lines: string[] = [this.getCSVHeaderLine()];

    for (const item of userItems) {
      const row = this.transformItemToRow(item);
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
        where: and(eq(items.userId, userId), isNull(items.deletedAt)),
        with: WITH_PLACE,
        orderBy: (items, { asc }) => [asc(items.name)],
        limit: batchSize,
        offset: offset,
      });

      if (batch.length === 0) break;

      const lines: string[] = [];
      for (const item of batch) {
        const row = this.transformItemToRow(item);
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

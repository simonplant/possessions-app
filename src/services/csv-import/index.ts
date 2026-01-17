import { Database } from '@/db/client';
import { items, buildings, locations } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { HistoryService } from '@/services/history';
import { ItemState } from '@/db/schema/items';

/**
 * CSV column mapping for import
 * Maps user's CSV columns to internal item fields
 */
export interface ColumnMapping {
  csvColumn: string;
  itemField: ImportableField | null;
}

/**
 * Fields that can be imported from CSV
 */
export type ImportableField =
  | 'name'
  | 'description'
  | 'category'
  | 'subCategory'
  | 'quantity'
  | 'value'
  | 'purchaseDate'
  | 'purchasePrice'
  | 'notes'
  | 'buildingName'
  | 'locationName'
  | 'containerName';

/**
 * Human-readable labels for importable fields
 */
export const IMPORTABLE_FIELD_LABELS: Record<ImportableField, string> = {
  name: 'Name',
  description: 'Description',
  category: 'Category',
  subCategory: 'Sub-Category',
  quantity: 'Quantity',
  value: 'Value',
  purchaseDate: 'Purchase Date',
  purchasePrice: 'Purchase Price',
  notes: 'Notes',
  buildingName: 'Building',
  locationName: 'Room/Location',
  containerName: 'Container',
};

/**
 * List of importable fields for UI
 */
export const IMPORTABLE_FIELDS: ImportableField[] = [
  'name',
  'description',
  'category',
  'subCategory',
  'quantity',
  'value',
  'purchaseDate',
  'purchasePrice',
  'notes',
  'buildingName',
  'locationName',
  'containerName',
];

/**
 * Parsed CSV row with raw string values
 */
export interface ParsedCSVRow {
  rowNumber: number;
  values: Record<string, string>;
}

/**
 * Preview row for display before import
 */
export interface PreviewRow {
  rowNumber: number;
  mappedValues: {
    name: string;
    description: string;
    category: string;
    location: string;
    value: string;
  };
  hasErrors: boolean;
  errors: string[];
}

/**
 * Import result for a single row
 */
export interface ImportRowResult {
  rowNumber: number;
  success: boolean;
  itemId?: string;
  itemName?: string;
  error?: string;
}

/**
 * Overall import summary
 */
export interface ImportSummary {
  totalRows: number;
  successCount: number;
  errorCount: number;
  results: ImportRowResult[];
  importedAt: string;
}

/**
 * CSV Import Service
 * Handles parsing, mapping, previewing, and importing CSV data
 */
export class CSVImportService {
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  /**
   * Parse a CSV line handling quoted values with commas and escaped quotes
   */
  parseCSVLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (inQuotes) {
        if (char === '"') {
          // Check for escaped quote (double quote)
          if (line[i + 1] === '"') {
            current += '"';
            i++;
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
          result.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
    }

    result.push(current.trim());
    return result;
  }

  /**
   * Parse CSV content and extract headers and rows
   */
  parseCSV(content: string): {
    headers: string[];
    rows: ParsedCSVRow[];
    errors: string[];
  } {
    const errors: string[] = [];
    const lines = content.split(/\r?\n/).filter((line) => line.trim());

    if (lines.length === 0) {
      return { headers: [], rows: [], errors: ['CSV file is empty'] };
    }

    const headers = this.parseCSVLine(lines[0]);
    const rows: ParsedCSVRow[] = [];

    for (let i = 1; i < lines.length; i++) {
      const values = this.parseCSVLine(lines[i]);

      // Skip empty rows
      if (values.every((v) => !v)) {
        continue;
      }

      const rowValues: Record<string, string> = {};
      headers.forEach((header, index) => {
        rowValues[header] = values[index] || '';
      });

      rows.push({
        rowNumber: i + 1, // 1-indexed for user display
        values: rowValues,
      });
    }

    return { headers, rows, errors };
  }

  /**
   * Auto-suggest column mappings based on header names
   */
  suggestMappings(headers: string[]): ColumnMapping[] {
    const mappings: ColumnMapping[] = [];

    // Common header name patterns for each field
    const patterns: Record<ImportableField, RegExp[]> = {
      name: [/^name$/i, /^item\s*name$/i, /^title$/i, /^item$/i],
      description: [/^desc(ription)?$/i, /^details?$/i],
      category: [/^category$/i, /^type$/i, /^cat$/i],
      subCategory: [/^sub\s*cat(egory)?$/i, /^subcategory$/i],
      quantity: [/^qty$/i, /^quantity$/i, /^count$/i, /^amount$/i],
      value: [/^value$/i, /^price$/i, /^cost$/i, /^worth$/i],
      purchaseDate: [/^purchase\s*date$/i, /^bought\s*on$/i, /^acquired$/i, /^date$/i],
      purchasePrice: [/^purchase\s*price$/i, /^original\s*price$/i, /^paid$/i],
      notes: [/^notes?$/i, /^comments?$/i, /^remarks?$/i],
      buildingName: [/^building$/i, /^property$/i, /^home$/i, /^house$/i],
      locationName: [/^location$/i, /^room$/i, /^area$/i, /^place$/i],
      containerName: [/^container$/i, /^box$/i, /^bin$/i, /^storage$/i],
    };

    for (const header of headers) {
      let matchedField: ImportableField | null = null;

      for (const [field, fieldPatterns] of Object.entries(patterns)) {
        for (const pattern of fieldPatterns) {
          if (pattern.test(header)) {
            matchedField = field as ImportableField;
            break;
          }
        }
        if (matchedField) break;
      }

      mappings.push({
        csvColumn: header,
        itemField: matchedField,
      });
    }

    return mappings;
  }

  /**
   * Generate preview rows for display before import
   */
  generatePreview(
    rows: ParsedCSVRow[],
    mappings: ColumnMapping[],
    maxRows: number = 10
  ): PreviewRow[] {
    const previewRows: PreviewRow[] = [];
    const mappingLookup = new Map<string, ImportableField | null>();

    for (const mapping of mappings) {
      mappingLookup.set(mapping.csvColumn, mapping.itemField);
    }

    // Find which CSV columns map to which fields
    const fieldToColumn = new Map<ImportableField, string>();
    for (const mapping of mappings) {
      if (mapping.itemField) {
        fieldToColumn.set(mapping.itemField, mapping.csvColumn);
      }
    }

    for (let i = 0; i < Math.min(rows.length, maxRows); i++) {
      const row = rows[i];
      const errors: string[] = [];

      // Get mapped values
      const getValue = (field: ImportableField): string => {
        const column = fieldToColumn.get(field);
        return column ? row.values[column] || '' : '';
      };

      const name = getValue('name');
      const building = getValue('buildingName');
      const location = getValue('locationName');

      // Validate required fields
      if (!name) {
        errors.push('Name is required');
      }

      // Build location display string
      const locationParts = [building, location].filter(Boolean);
      const locationDisplay = locationParts.length > 0 ? locationParts.join(' > ') : 'Unknown';

      previewRows.push({
        rowNumber: row.rowNumber,
        mappedValues: {
          name: name || '(missing)',
          description: getValue('description'),
          category: getValue('category') || 'Uncategorized',
          location: locationDisplay,
          value: getValue('value'),
        },
        hasErrors: errors.length > 0,
        errors,
      });
    }

    return previewRows;
  }

  /**
   * Import items from parsed CSV data
   */
  async importItems(
    userId: string,
    rows: ParsedCSVRow[],
    mappings: ColumnMapping[]
  ): Promise<ImportSummary> {
    const results: ImportRowResult[] = [];
    let successCount = 0;
    let errorCount = 0;

    // Build mapping lookup
    const fieldToColumn = new Map<ImportableField, string>();
    for (const mapping of mappings) {
      if (mapping.itemField) {
        fieldToColumn.set(mapping.itemField, mapping.csvColumn);
      }
    }

    // Get or create "Unknown" building for unmapped locations
    const unknownBuilding = await this.getOrCreateUnknownBuilding(userId);
    const unknownLocation = await this.getOrCreateUnknownLocation(unknownBuilding.id);

    for (const row of rows) {
      try {
        const getValue = (field: ImportableField): string => {
          const column = fieldToColumn.get(field);
          return column ? row.values[column]?.trim() || '' : '';
        };

        const name = getValue('name');

        // Validate required field
        if (!name) {
          results.push({
            rowNumber: row.rowNumber,
            success: false,
            error: 'Name is required',
          });
          errorCount++;
          continue;
        }

        // Resolve building and location
        const buildingName = getValue('buildingName');
        const locationName = getValue('locationName');
        let buildingId: string | undefined;
        let locationId: string | undefined;

        if (buildingName) {
          const building = await this.findBuildingByName(userId, buildingName);
          if (building) {
            buildingId = building.id;
            if (locationName) {
              const location = await this.findLocationByName(building.id, locationName);
              locationId = location?.id;
            }
          }
        }

        // Use Unknown location if not mapped
        if (!buildingId) {
          buildingId = unknownBuilding.id;
          locationId = unknownLocation.id;
        }

        // Parse numeric values
        const quantity = this.parseNumber(getValue('quantity')) || 1;
        const value = this.parseNumber(getValue('value'));
        const purchasePrice = this.parseNumber(getValue('purchasePrice'));

        // Parse date
        const purchaseDate = this.parseDate(getValue('purchaseDate'));

        // Create item
        const [item] = await this.db
          .insert(items)
          .values({
            userId,
            name,
            description: getValue('description') || null,
            category: getValue('category') || null,
            subCategory: getValue('subCategory') || null,
            quantity: quantity.toString(),
            value: value?.toString() || null,
            purchasePrice: purchasePrice?.toString() || null,
            purchaseDate: purchaseDate || null,
            notes: getValue('notes') || null,
            currentBuildingId: buildingId,
            currentLocationId: locationId,
            state: ItemState.ACTIVE,
          })
          .returning();

        // Record creation in history
        await this.historyService.recordCreated({
          itemId: item.id,
          actorId: userId,
          buildingId: item.currentBuildingId || undefined,
          locationId: item.currentLocationId || undefined,
          state: item.state || undefined,
        });

        results.push({
          rowNumber: row.rowNumber,
          success: true,
          itemId: item.id,
          itemName: item.name,
        });
        successCount++;
      } catch (error) {
        results.push({
          rowNumber: row.rowNumber,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        errorCount++;
      }
    }

    return {
      totalRows: rows.length,
      successCount,
      errorCount,
      results,
      importedAt: new Date().toISOString(),
    };
  }

  /**
   * Find building by name for a user
   */
  private async findBuildingByName(userId: string, name: string) {
    return this.db.query.buildings.findFirst({
      where: and(eq(buildings.userId, userId), eq(buildings.name, name)),
    });
  }

  /**
   * Find location by name within a building
   */
  private async findLocationByName(buildingId: string, name: string) {
    return this.db.query.locations.findFirst({
      where: and(eq(locations.buildingId, buildingId), eq(locations.name, name)),
    });
  }

  /**
   * Get or create "Unknown" building for unmapped items
   */
  private async getOrCreateUnknownBuilding(userId: string) {
    const existing = await this.db.query.buildings.findFirst({
      where: and(eq(buildings.userId, userId), eq(buildings.name, 'Unknown')),
    });

    if (existing) {
      return existing;
    }

    const [building] = await this.db
      .insert(buildings)
      .values({
        userId,
        name: 'Unknown',
        type: 'other',
      })
      .returning();

    return building;
  }

  /**
   * Get or create "Unknown" location within a building
   */
  private async getOrCreateUnknownLocation(buildingId: string) {
    const existing = await this.db.query.locations.findFirst({
      where: and(eq(locations.buildingId, buildingId), eq(locations.name, 'Unknown')),
    });

    if (existing) {
      return existing;
    }

    const [location] = await this.db
      .insert(locations)
      .values({
        buildingId,
        name: 'Unknown',
        type: 'other',
      })
      .returning();

    return location;
  }

  /**
   * Parse a string to a number, returning undefined if invalid
   */
  private parseNumber(value: string): number | undefined {
    if (!value) return undefined;
    // Remove currency symbols and commas
    const cleaned = value.replace(/[$,£€]/g, '').trim();
    const num = parseFloat(cleaned);
    return isNaN(num) ? undefined : num;
  }

  /**
   * Parse a date string to ISO format, returning undefined if invalid
   */
  private parseDate(value: string): string | undefined {
    if (!value) return undefined;

    // Try parsing common date formats
    const date = new Date(value);
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0];
    }

    // Try MM/DD/YYYY format
    const parts = value.split(/[\/\-]/);
    if (parts.length === 3) {
      const [month, day, year] = parts;
      const parsed = new Date(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString().split('T')[0];
      }
    }

    return undefined;
  }

  /**
   * Validate CSV content before processing
   */
  validateCSV(content: string): { valid: boolean; error?: string } {
    if (!content || !content.trim()) {
      return { valid: false, error: 'CSV file is empty' };
    }

    const lines = content.split(/\r?\n/).filter((line) => line.trim());

    if (lines.length < 2) {
      return { valid: false, error: 'CSV must have a header row and at least one data row' };
    }

    const headers = this.parseCSVLine(lines[0]);
    if (headers.length === 0) {
      return { valid: false, error: 'CSV header row is empty' };
    }

    // Check for duplicate headers
    const uniqueHeaders = new Set(headers.filter(Boolean));
    if (uniqueHeaders.size !== headers.filter(Boolean).length) {
      return { valid: false, error: 'CSV contains duplicate column headers' };
    }

    return { valid: true };
  }
}

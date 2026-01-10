/**
 * ItemCorrectionService
 *
 * Handles item corrections with minimal friction:
 * - Partial updates (only changed fields)
 * - Field-level change logging to history
 * - Undo functionality within 30-second window
 * - Edit conflict detection
 * - Auto-save support (500ms debounce handled by client)
 */

import { eq, and } from 'drizzle-orm';
import { items } from '@/db/schema/items';
import { itemHistory, ItemEventType } from '@/db/schema/item-history';
import type { Database } from '@/db/client';

/**
 * Field change record for history tracking
 */
export interface FieldChange {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

/**
 * Result of an item correction operation
 */
export interface CorrectionResult {
  item: typeof items.$inferSelect;
  changes: FieldChange[];
  historyId: string;
  canUndo: boolean;
  undoExpiresAt: Date;
}

/**
 * Undo record stored in memory with TTL
 */
interface UndoRecord {
  historyId: string;
  itemId: string;
  userId: string;
  previousValues: Record<string, unknown>;
  expiresAt: Date;
}

/**
 * Validation error with field-level details
 */
export interface ValidationError {
  field: string;
  message: string;
}

/**
 * Validation result
 */
export type ValidationResult = { valid: true } | { valid: false; errors: ValidationError[] };

/**
 * Fields that can be corrected (editable fields)
 */
export const EDITABLE_FIELDS = [
  'name',
  'description',
  'category',
  'subCategory',
  'notes',
  'value',
  'quantity',
  'purchaseDate',
  'purchasePrice',
  'destination',
] as const;

export type EditableField = (typeof EDITABLE_FIELDS)[number];

/**
 * Maximum length constraints for string fields
 */
const FIELD_CONSTRAINTS = {
  name: { maxLength: 255, required: true },
  description: { maxLength: 5000, required: false },
  category: { maxLength: 100, required: false },
  subCategory: { maxLength: 100, required: false },
  notes: { maxLength: 10000, required: false },
  destination: { maxLength: 500, required: false },
} as const;

/**
 * Undo window duration in milliseconds (30 seconds)
 */
const UNDO_WINDOW_MS = 30 * 1000;

export class ItemCorrectionService {
  private undoRecords: Map<string, UndoRecord> = new Map();

  constructor(private db: Database) {
    // Clean up expired undo records periodically
    this.startUndoCleanup();
  }

  /**
   * Start periodic cleanup of expired undo records
   */
  private startUndoCleanup() {
    // Clean up every 10 seconds
    setInterval(() => {
      const now = new Date();
      for (const [key, record] of this.undoRecords.entries()) {
        if (record.expiresAt < now) {
          this.undoRecords.delete(key);
        }
      }
    }, 10000);
  }

  /**
   * Validate correction input
   *
   * Returns field-level error messages for invalid input
   */
  validateCorrection(data: Record<string, unknown>): ValidationResult {
    const errors: ValidationError[] = [];

    // Check name field if provided
    if ('name' in data) {
      if (data.name === null || data.name === undefined || data.name === '') {
        errors.push({ field: 'name', message: 'Name is required' });
      } else if (typeof data.name === 'string') {
        if (data.name.length > FIELD_CONSTRAINTS.name.maxLength) {
          errors.push({
            field: 'name',
            message: `Name must be ${FIELD_CONSTRAINTS.name.maxLength} characters or less`,
          });
        }
        if (data.name.trim().length === 0) {
          errors.push({ field: 'name', message: 'Name cannot be only whitespace' });
        }
      } else {
        errors.push({ field: 'name', message: 'Name must be a string' });
      }
    }

    // Check description field if provided
    if ('description' in data && data.description !== null && data.description !== undefined) {
      if (typeof data.description !== 'string') {
        errors.push({ field: 'description', message: 'Description must be a string' });
      } else if (data.description.length > FIELD_CONSTRAINTS.description.maxLength) {
        errors.push({
          field: 'description',
          message: `Description must be ${FIELD_CONSTRAINTS.description.maxLength} characters or less`,
        });
      }
    }

    // Check category field if provided
    if ('category' in data && data.category !== null && data.category !== undefined) {
      if (typeof data.category !== 'string') {
        errors.push({ field: 'category', message: 'Category must be a string' });
      } else if (data.category.length > FIELD_CONSTRAINTS.category.maxLength) {
        errors.push({
          field: 'category',
          message: `Category must be ${FIELD_CONSTRAINTS.category.maxLength} characters or less`,
        });
      }
    }

    // Check subCategory field if provided
    if ('subCategory' in data && data.subCategory !== null && data.subCategory !== undefined) {
      if (typeof data.subCategory !== 'string') {
        errors.push({ field: 'subCategory', message: 'Sub-category must be a string' });
      } else if (data.subCategory.length > FIELD_CONSTRAINTS.subCategory.maxLength) {
        errors.push({
          field: 'subCategory',
          message: `Sub-category must be ${FIELD_CONSTRAINTS.subCategory.maxLength} characters or less`,
        });
      }
    }

    // Check notes field if provided
    if ('notes' in data && data.notes !== null && data.notes !== undefined) {
      if (typeof data.notes !== 'string') {
        errors.push({ field: 'notes', message: 'Notes must be a string' });
      } else if (data.notes.length > FIELD_CONSTRAINTS.notes.maxLength) {
        errors.push({
          field: 'notes',
          message: `Notes must be ${FIELD_CONSTRAINTS.notes.maxLength} characters or less`,
        });
      }
    }

    // Check destination field if provided
    if ('destination' in data && data.destination !== null && data.destination !== undefined) {
      if (typeof data.destination !== 'string') {
        errors.push({ field: 'destination', message: 'Destination must be a string' });
      } else if (data.destination.length > FIELD_CONSTRAINTS.destination.maxLength) {
        errors.push({
          field: 'destination',
          message: `Destination must be ${FIELD_CONSTRAINTS.destination.maxLength} characters or less`,
        });
      }
    }

    // Check value field if provided
    if ('value' in data && data.value !== null && data.value !== undefined) {
      const value = typeof data.value === 'string' ? parseFloat(data.value) : data.value;
      if (typeof value !== 'number' || isNaN(value)) {
        errors.push({ field: 'value', message: 'Value must be a valid number' });
      } else if (value < 0) {
        errors.push({ field: 'value', message: 'Value cannot be negative' });
      }
    }

    // Check quantity field if provided
    if ('quantity' in data && data.quantity !== null && data.quantity !== undefined) {
      const quantity =
        typeof data.quantity === 'string' ? parseFloat(data.quantity) : data.quantity;
      if (typeof quantity !== 'number' || isNaN(quantity)) {
        errors.push({ field: 'quantity', message: 'Quantity must be a valid number' });
      } else if (quantity < 0) {
        errors.push({ field: 'quantity', message: 'Quantity cannot be negative' });
      }
    }

    // Check purchasePrice field if provided
    if (
      'purchasePrice' in data &&
      data.purchasePrice !== null &&
      data.purchasePrice !== undefined
    ) {
      const price =
        typeof data.purchasePrice === 'string'
          ? parseFloat(data.purchasePrice)
          : data.purchasePrice;
      if (typeof price !== 'number' || isNaN(price)) {
        errors.push({ field: 'purchasePrice', message: 'Purchase price must be a valid number' });
      } else if (price < 0) {
        errors.push({ field: 'purchasePrice', message: 'Purchase price cannot be negative' });
      }
    }

    // Check purchaseDate field if provided
    if ('purchaseDate' in data && data.purchaseDate !== null && data.purchaseDate !== undefined) {
      if (typeof data.purchaseDate !== 'string') {
        errors.push({ field: 'purchaseDate', message: 'Purchase date must be a string' });
      } else {
        // Validate date format (YYYY-MM-DD)
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(data.purchaseDate)) {
          errors.push({
            field: 'purchaseDate',
            message: 'Purchase date must be in YYYY-MM-DD format',
          });
        } else {
          // Parse and validate the date components match (catches invalid dates like Feb 31)
          const [year, month, day] = data.purchaseDate.split('-').map(Number);
          const parsedDate = new Date(year, month - 1, day);
          if (
            isNaN(parsedDate.getTime()) ||
            parsedDate.getFullYear() !== year ||
            parsedDate.getMonth() !== month - 1 ||
            parsedDate.getDate() !== day
          ) {
            errors.push({ field: 'purchaseDate', message: 'Purchase date is not a valid date' });
          }
        }
      }
    }

    return errors.length === 0 ? { valid: true } : { valid: false, errors };
  }

  /**
   * Correct (update) an item with partial data
   *
   * - Only updates provided fields
   * - Logs field-level changes to history
   * - Creates undo record with 30-second window
   * - Detects edit conflicts via updatedAt timestamp
   */
  async correctItem(params: {
    itemId: string;
    userId: string;
    actorId?: string;
    data: Partial<Record<EditableField, unknown>>;
    expectedUpdatedAt?: Date;
  }): Promise<CorrectionResult> {
    // Validate input
    const validation = this.validateCorrection(params.data);
    if (!validation.valid) {
      const errorMessages = validation.errors.map((e) => `${e.field}: ${e.message}`).join('; ');
      throw new ItemCorrectionError(`Validation failed: ${errorMessages}`, validation.errors);
    }

    // Get current item state
    const currentItem = await this.db.query.items.findFirst({
      where: and(eq(items.id, params.itemId), eq(items.userId, params.userId)),
    });

    if (!currentItem) {
      throw new ItemCorrectionError('Item not found or access denied', [
        { field: 'itemId', message: 'Item not found or access denied' },
      ]);
    }

    // Check for edit conflicts
    if (params.expectedUpdatedAt) {
      const expectedTime = params.expectedUpdatedAt.getTime();
      const actualTime = currentItem.updatedAt.getTime();

      if (actualTime !== expectedTime) {
        throw new EditConflictError(
          'Item was modified by another user or session',
          currentItem.updatedAt
        );
      }
    }

    // Calculate field changes
    const changes: FieldChange[] = [];
    const previousValues: Record<string, unknown> = {};
    const updateData: Record<string, unknown> = {};

    for (const [field, newValue] of Object.entries(params.data)) {
      if (!EDITABLE_FIELDS.includes(field as EditableField)) {
        continue; // Skip non-editable fields
      }

      const oldValue = currentItem[field as keyof typeof currentItem];

      // Only record change if value is different
      // Handle null/undefined comparison
      const oldNormalized = oldValue ?? null;
      const newNormalized = newValue ?? null;

      if (oldNormalized !== newNormalized) {
        changes.push({
          field,
          oldValue: oldNormalized,
          newValue: newNormalized,
        });
        previousValues[field] = oldNormalized;
        updateData[field] = newNormalized;
      }
    }

    // If no actual changes, return early with current item
    if (changes.length === 0) {
      return {
        item: currentItem,
        changes: [],
        historyId: '',
        canUndo: false,
        undoExpiresAt: new Date(),
      };
    }

    // Update the item
    const [updatedItem] = await this.db
      .update(items)
      .set({
        ...updateData,
        updatedAt: new Date(),
      })
      .where(eq(items.id, params.itemId))
      .returning();

    // Log to history with field-level details
    const [historyEvent] = await this.db
      .insert(itemHistory)
      .values({
        itemId: params.itemId,
        eventType: ItemEventType.UPDATED,
        actorId: params.actorId || params.userId,
        actorType: 'user',
        metadata: {
          changes: changes.map((c) => ({
            field: c.field,
            oldValue: c.oldValue,
            newValue: c.newValue,
          })),
        },
        notes: `Updated fields: ${changes.map((c) => c.field).join(', ')}`,
      })
      .returning();

    // Create undo record with 30-second window
    const undoExpiresAt = new Date(Date.now() + UNDO_WINDOW_MS);
    const undoKey = historyEvent.id;

    this.undoRecords.set(undoKey, {
      historyId: historyEvent.id,
      itemId: params.itemId,
      userId: params.userId,
      previousValues,
      expiresAt: undoExpiresAt,
    });

    return {
      item: updatedItem,
      changes,
      historyId: historyEvent.id,
      canUndo: true,
      undoExpiresAt,
    };
  }

  /**
   * Undo a recent correction within 30-second window
   *
   * Uses the historyId from the correction result to identify which edit to undo
   */
  async undoCorrection(params: {
    historyId: string;
    userId: string;
  }): Promise<CorrectionResult | null> {
    const undoRecord = this.undoRecords.get(params.historyId);

    if (!undoRecord) {
      throw new UndoExpiredError('Undo window has expired or correction not found');
    }

    // Verify ownership
    if (undoRecord.userId !== params.userId) {
      throw new ItemCorrectionError('Access denied', [
        { field: 'historyId', message: 'You cannot undo this correction' },
      ]);
    }

    // Check if undo window has expired
    if (undoRecord.expiresAt < new Date()) {
      this.undoRecords.delete(params.historyId);
      throw new UndoExpiredError('Undo window has expired');
    }

    // Get current item to verify it still exists and is owned by user
    const currentItem = await this.db.query.items.findFirst({
      where: and(eq(items.id, undoRecord.itemId), eq(items.userId, params.userId)),
    });

    if (!currentItem) {
      this.undoRecords.delete(params.historyId);
      throw new ItemCorrectionError('Item not found or access denied', [
        { field: 'itemId', message: 'Item not found or access denied' },
      ]);
    }

    // Calculate reverse changes
    const changes: FieldChange[] = [];
    for (const [field, previousValue] of Object.entries(undoRecord.previousValues)) {
      const currentValue = currentItem[field as keyof typeof currentItem];
      if (currentValue !== previousValue) {
        changes.push({
          field,
          oldValue: currentValue,
          newValue: previousValue,
        });
      }
    }

    // Restore previous values
    const [restoredItem] = await this.db
      .update(items)
      .set({
        ...undoRecord.previousValues,
        updatedAt: new Date(),
      })
      .where(eq(items.id, undoRecord.itemId))
      .returning();

    // Log the undo operation to history
    const [historyEvent] = await this.db
      .insert(itemHistory)
      .values({
        itemId: undoRecord.itemId,
        eventType: ItemEventType.UPDATED,
        actorId: params.userId,
        actorType: 'user',
        metadata: {
          undoneHistoryId: params.historyId,
          changes: changes.map((c) => ({
            field: c.field,
            oldValue: c.oldValue,
            newValue: c.newValue,
          })),
        },
        notes: `Undid changes to fields: ${changes.map((c) => c.field).join(', ')}`,
      })
      .returning();

    // Remove the undo record (can only undo once)
    this.undoRecords.delete(params.historyId);

    return {
      item: restoredItem,
      changes,
      historyId: historyEvent.id,
      canUndo: false, // Cannot undo an undo
      undoExpiresAt: new Date(),
    };
  }

  /**
   * Check if an undo is still available for a given history ID
   */
  canUndo(historyId: string, userId: string): boolean {
    const undoRecord = this.undoRecords.get(historyId);
    if (!undoRecord) return false;
    if (undoRecord.userId !== userId) return false;
    if (undoRecord.expiresAt < new Date()) {
      this.undoRecords.delete(historyId);
      return false;
    }
    return true;
  }

  /**
   * Get undo expiration time for a given history ID
   */
  getUndoExpiration(historyId: string, userId: string): Date | null {
    const undoRecord = this.undoRecords.get(historyId);
    if (!undoRecord) return null;
    if (undoRecord.userId !== userId) return null;
    if (undoRecord.expiresAt < new Date()) {
      this.undoRecords.delete(historyId);
      return null;
    }
    return undoRecord.expiresAt;
  }

  /**
   * Get the last updatedAt timestamp for conflict detection
   */
  async getItemUpdatedAt(itemId: string, userId: string): Promise<Date | null> {
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.userId, userId)),
      columns: { updatedAt: true },
    });
    return item?.updatedAt ?? null;
  }

  /**
   * Get item with only editable fields (for inline editing UI)
   */
  async getEditableFields(
    itemId: string,
    userId: string
  ): Promise<Record<EditableField, unknown> | null> {
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.userId, userId)),
    });

    if (!item) return null;

    const result: Partial<Record<EditableField, unknown>> = {};
    for (const field of EDITABLE_FIELDS) {
      result[field] = item[field as keyof typeof item];
    }
    return result as Record<EditableField, unknown>;
  }
}

/**
 * Custom error for validation failures
 */
export class ItemCorrectionError extends Error {
  constructor(
    message: string,
    public readonly errors: ValidationError[]
  ) {
    super(message);
    this.name = 'ItemCorrectionError';
  }
}

/**
 * Custom error for edit conflicts
 */
export class EditConflictError extends Error {
  constructor(
    message: string,
    public readonly serverUpdatedAt: Date
  ) {
    super(message);
    this.name = 'EditConflictError';
  }
}

/**
 * Custom error for expired undo window
 */
export class UndoExpiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UndoExpiredError';
  }
}

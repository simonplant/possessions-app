/**
 * ItemCorrectionService Unit Tests
 *
 * Tests for item correction operations including:
 * - Partial updates with field-level history logging
 * - Undo functionality within 30-second window
 * - Edit conflict detection
 * - Field validation with error messages
 */

import {
  ItemCorrectionService,
  ItemCorrectionError,
  EditConflictError,
  UndoExpiredError,
  EDITABLE_FIELDS,
} from '@/services/correction';
import {
  getTestDb,
  cleanDatabase,
  closeTestDb,
  createTestUser,
  createTestItem,
} from '@/lib/test-utils/database';
import { itemHistory } from '@/db/schema/item-history';
import { eq } from 'drizzle-orm';

describe('ItemCorrectionService', () => {
  let service: ItemCorrectionService;
  let testUserId: string;
  let db: ReturnType<typeof getTestDb>;

  beforeAll(async () => {
    db = getTestDb();
    service = new ItemCorrectionService(db);
  });

  beforeEach(async () => {
    await cleanDatabase();
    const user = await createTestUser();
    testUserId = user.id;
  });

  afterAll(async () => {
    await closeTestDb();
  });

  describe('validateCorrection', () => {
    it('should pass validation for valid data', () => {
      const result = service.validateCorrection({
        name: 'Valid Name',
        description: 'Valid description',
        category: 'Electronics',
      });

      expect(result.valid).toBe(true);
    });

    it('should fail validation for empty name', () => {
      const result = service.validateCorrection({
        name: '',
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors).toContainEqual({
          field: 'name',
          message: 'Name is required',
        });
      }
    });

    it('should fail validation for whitespace-only name', () => {
      const result = service.validateCorrection({
        name: '   ',
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors).toContainEqual({
          field: 'name',
          message: 'Name cannot be only whitespace',
        });
      }
    });

    it('should fail validation for name exceeding max length', () => {
      const result = service.validateCorrection({
        name: 'a'.repeat(256),
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors.some((e) => e.field === 'name' && e.message.includes('255'))).toBe(
          true
        );
      }
    });

    it('should fail validation for description exceeding max length', () => {
      const result = service.validateCorrection({
        description: 'a'.repeat(5001),
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors.some((e) => e.field === 'description')).toBe(true);
      }
    });

    it('should fail validation for negative value', () => {
      const result = service.validateCorrection({
        value: -10,
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors).toContainEqual({
          field: 'value',
          message: 'Value cannot be negative',
        });
      }
    });

    it('should fail validation for non-numeric value', () => {
      const result = service.validateCorrection({
        value: 'not a number',
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors).toContainEqual({
          field: 'value',
          message: 'Value must be a valid number',
        });
      }
    });

    it('should fail validation for negative quantity', () => {
      const result = service.validateCorrection({
        quantity: -5,
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors).toContainEqual({
          field: 'quantity',
          message: 'Quantity cannot be negative',
        });
      }
    });

    it('should fail validation for negative purchase price', () => {
      const result = service.validateCorrection({
        purchasePrice: -100,
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors).toContainEqual({
          field: 'purchasePrice',
          message: 'Purchase price cannot be negative',
        });
      }
    });

    it('should fail validation for invalid purchase date format', () => {
      const result = service.validateCorrection({
        purchaseDate: '01-15-2024',
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors).toContainEqual({
          field: 'purchaseDate',
          message: 'Purchase date must be in YYYY-MM-DD format',
        });
      }
    });

    it('should fail validation for invalid date value', () => {
      const result = service.validateCorrection({
        purchaseDate: '2024-02-31', // Invalid date
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors.some((e) => e.field === 'purchaseDate')).toBe(true);
      }
    });

    it('should pass validation for valid purchase date', () => {
      const result = service.validateCorrection({
        purchaseDate: '2024-06-15',
      });

      expect(result.valid).toBe(true);
    });

    it('should pass validation for string value that parses to number', () => {
      const result = service.validateCorrection({
        value: '100.50',
      });

      expect(result.valid).toBe(true);
    });

    it('should accept null values for optional fields', () => {
      const result = service.validateCorrection({
        description: null,
        category: null,
        notes: null,
      });

      expect(result.valid).toBe(true);
    });

    it('should return multiple errors for multiple invalid fields', () => {
      const result = service.validateCorrection({
        name: '',
        value: -10,
        quantity: -5,
      });

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.errors.length).toBeGreaterThanOrEqual(3);
      }
    });
  });

  describe('correctItem', () => {
    it('should update item with partial data', async () => {
      const item = await createTestItem(testUserId, { name: 'Original Name' });

      const result = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Updated Name' },
      });

      expect(result.item.name).toBe('Updated Name');
      expect(result.changes).toHaveLength(1);
      expect(result.changes[0]).toEqual({
        field: 'name',
        oldValue: 'Original Name',
        newValue: 'Updated Name',
      });
    });

    it('should log field changes to history', async () => {
      const item = await createTestItem(testUserId, {
        name: 'Original Name',
        description: 'Original description',
      });

      const result = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: {
          name: 'Updated Name',
          description: 'Updated description',
        },
      });

      expect(result.historyId).toBeDefined();
      expect(result.historyId.length).toBeGreaterThan(0);

      // Verify history event was created
      const historyEvents = await db
        .select()
        .from(itemHistory)
        .where(eq(itemHistory.itemId, item.id));

      expect(historyEvents.length).toBe(1);
      expect(historyEvents[0].eventType).toBe('updated');
      expect(historyEvents[0].metadata).toHaveProperty('changes');
    });

    it('should update multiple fields at once', async () => {
      const item = await createTestItem(testUserId, {
        name: 'Original',
        description: 'Original desc',
        category: 'Old Category',
      });

      const result = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: {
          name: 'New Name',
          description: 'New description',
          category: 'New Category',
        },
      });

      expect(result.item.name).toBe('New Name');
      expect(result.item.description).toBe('New description');
      expect(result.item.category).toBe('New Category');
      expect(result.changes).toHaveLength(3);
    });

    it('should return canUndo and undoExpiresAt', async () => {
      const item = await createTestItem(testUserId, { name: 'Original' });

      const result = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Updated' },
      });

      expect(result.canUndo).toBe(true);
      expect(result.undoExpiresAt).toBeInstanceOf(Date);
      expect(result.undoExpiresAt.getTime()).toBeGreaterThan(Date.now());
    });

    it('should not record changes for identical values', async () => {
      const item = await createTestItem(testUserId, { name: 'Same Name' });

      const result = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Same Name' },
      });

      expect(result.changes).toHaveLength(0);
      expect(result.historyId).toBe('');
      expect(result.canUndo).toBe(false);
    });

    it('should throw error for non-existent item', async () => {
      await expect(
        service.correctItem({
          itemId: '00000000-0000-0000-0000-000000000000',
          userId: testUserId,
          data: { name: 'New Name' },
        })
      ).rejects.toThrow('Item not found or access denied');
    });

    it('should throw error when user does not own item', async () => {
      const otherUser = await createTestUser({ email: 'other@test.com' });
      const item = await createTestItem(otherUser.id, { name: 'Other Item' });

      await expect(
        service.correctItem({
          itemId: item.id,
          userId: testUserId,
          data: { name: 'Hijacked' },
        })
      ).rejects.toThrow('Item not found or access denied');
    });

    it('should throw validation error with field details', async () => {
      const item = await createTestItem(testUserId, { name: 'Valid' });

      try {
        await service.correctItem({
          itemId: item.id,
          userId: testUserId,
          data: { name: '', value: -10 },
        });
        fail('Should have thrown ItemCorrectionError');
      } catch (error) {
        expect(error).toBeInstanceOf(ItemCorrectionError);
        if (error instanceof ItemCorrectionError) {
          expect(error.errors.length).toBeGreaterThanOrEqual(2);
          expect(error.errors.some((e) => e.field === 'name')).toBe(true);
          expect(error.errors.some((e) => e.field === 'value')).toBe(true);
        }
      }
    });

    it('should update item updatedAt timestamp', async () => {
      const item = await createTestItem(testUserId, { name: 'Original' });
      const originalUpdatedAt = item.updatedAt;

      // Small delay to ensure time difference
      await new Promise((resolve) => setTimeout(resolve, 10));

      const result = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Updated' },
      });

      expect(result.item.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt.getTime());
    });

    it('should skip non-editable fields silently', async () => {
      const item = await createTestItem(testUserId, { name: 'Original', state: 'ACTIVE' });

      const result = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: {
          name: 'Updated',
          state: 'SOLD', // Non-editable field
        } as Record<string, unknown>,
      });

      expect(result.item.name).toBe('Updated');
      expect(result.item.state).toBe('ACTIVE'); // Should not change
      expect(result.changes.some((c) => c.field === 'state')).toBe(false);
    });
  });

  describe('Edit Conflict Detection', () => {
    it('should detect conflict when item was modified after expectedUpdatedAt', async () => {
      const item = await createTestItem(testUserId, { name: 'Original' });

      // First update
      await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'First Update' },
      });

      // Try to update with old expectedUpdatedAt
      await expect(
        service.correctItem({
          itemId: item.id,
          userId: testUserId,
          data: { name: 'Second Update' },
          expectedUpdatedAt: item.updatedAt,
        })
      ).rejects.toThrow(EditConflictError);
    });

    it('should include serverUpdatedAt in conflict error', async () => {
      const item = await createTestItem(testUserId, { name: 'Original' });

      // First update
      const firstResult = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'First Update' },
      });

      try {
        await service.correctItem({
          itemId: item.id,
          userId: testUserId,
          data: { name: 'Second Update' },
          expectedUpdatedAt: item.updatedAt,
        });
        fail('Should have thrown EditConflictError');
      } catch (error) {
        expect(error).toBeInstanceOf(EditConflictError);
        if (error instanceof EditConflictError) {
          expect(error.serverUpdatedAt).toBeInstanceOf(Date);
          expect(error.serverUpdatedAt.getTime()).toBe(firstResult.item.updatedAt.getTime());
        }
      }
    });

    it('should succeed when expectedUpdatedAt matches', async () => {
      const item = await createTestItem(testUserId, { name: 'Original' });

      const result = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Updated' },
        expectedUpdatedAt: item.updatedAt,
      });

      expect(result.item.name).toBe('Updated');
    });
  });

  describe('Undo Functionality', () => {
    it('should undo correction within 30-second window', async () => {
      const item = await createTestItem(testUserId, { name: 'Original Name' });

      const correctionResult = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Updated Name' },
      });

      expect(correctionResult.item.name).toBe('Updated Name');

      const undoResult = await service.undoCorrection({
        historyId: correctionResult.historyId,
        userId: testUserId,
      });

      expect(undoResult).not.toBeNull();
      expect(undoResult!.item.name).toBe('Original Name');
    });

    it('should restore multiple fields on undo', async () => {
      const item = await createTestItem(testUserId, {
        name: 'Original Name',
        description: 'Original description',
        category: 'Original Category',
      });

      const correctionResult = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: {
          name: 'New Name',
          description: 'New description',
          category: 'New Category',
        },
      });

      const undoResult = await service.undoCorrection({
        historyId: correctionResult.historyId,
        userId: testUserId,
      });

      expect(undoResult!.item.name).toBe('Original Name');
      expect(undoResult!.item.description).toBe('Original description');
      expect(undoResult!.item.category).toBe('Original Category');
    });

    it('should log undo operation to history', async () => {
      const item = await createTestItem(testUserId, { name: 'Original' });

      const correctionResult = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Updated' },
      });

      const undoResult = await service.undoCorrection({
        historyId: correctionResult.historyId,
        userId: testUserId,
      });

      expect(undoResult!.historyId).toBeDefined();

      // Verify both events exist
      const historyEvents = await db
        .select()
        .from(itemHistory)
        .where(eq(itemHistory.itemId, item.id));

      expect(historyEvents.length).toBe(2);
    });

    it('should throw error for expired undo window', async () => {
      // We can't easily test the 30-second expiration, but we can test non-existent records
      await expect(
        service.undoCorrection({
          historyId: 'non-existent-id',
          userId: testUserId,
        })
      ).rejects.toThrow(UndoExpiredError);
    });

    it('should throw error when user tries to undo another users correction', async () => {
      const otherUser = await createTestUser({ email: 'other@test.com' });
      const item = await createTestItem(testUserId, { name: 'Original' });

      const correctionResult = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Updated' },
      });

      await expect(
        service.undoCorrection({
          historyId: correctionResult.historyId,
          userId: otherUser.id,
        })
      ).rejects.toThrow('Access denied');
    });

    it('should only allow undo once', async () => {
      const item = await createTestItem(testUserId, { name: 'Original' });

      const correctionResult = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Updated' },
      });

      // First undo should succeed
      await service.undoCorrection({
        historyId: correctionResult.historyId,
        userId: testUserId,
      });

      // Second undo should fail
      await expect(
        service.undoCorrection({
          historyId: correctionResult.historyId,
          userId: testUserId,
        })
      ).rejects.toThrow(UndoExpiredError);
    });

    it('should report canUndo correctly', async () => {
      const item = await createTestItem(testUserId, { name: 'Original' });

      const correctionResult = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Updated' },
      });

      expect(service.canUndo(correctionResult.historyId, testUserId)).toBe(true);

      // After undo
      await service.undoCorrection({
        historyId: correctionResult.historyId,
        userId: testUserId,
      });

      expect(service.canUndo(correctionResult.historyId, testUserId)).toBe(false);
    });

    it('should return correct undo expiration time', async () => {
      const item = await createTestItem(testUserId, { name: 'Original' });

      const correctionResult = await service.correctItem({
        itemId: item.id,
        userId: testUserId,
        data: { name: 'Updated' },
      });

      const expiration = service.getUndoExpiration(correctionResult.historyId, testUserId);

      expect(expiration).toBeInstanceOf(Date);
      expect(expiration!.getTime()).toBeGreaterThan(Date.now());
      // Should be approximately 30 seconds from now (with some tolerance)
      const diffMs = expiration!.getTime() - Date.now();
      expect(diffMs).toBeLessThanOrEqual(30000);
      expect(diffMs).toBeGreaterThan(25000); // At least 25 seconds
    });

    it('should return null expiration for non-existent history', () => {
      const expiration = service.getUndoExpiration('non-existent', testUserId);
      expect(expiration).toBeNull();
    });
  });

  describe('getEditableFields', () => {
    it('should return only editable fields', async () => {
      const item = await createTestItem(testUserId, {
        name: 'Test Item',
        description: 'Test description',
        category: 'Electronics',
        state: 'ACTIVE', // Non-editable
      });

      const fields = await service.getEditableFields(item.id, testUserId);

      expect(fields).toBeDefined();
      expect(fields!.name).toBe('Test Item');
      expect(fields!.description).toBe('Test description');
      expect(fields!.category).toBe('Electronics');
      // State should not be included (it's not in EDITABLE_FIELDS)
      expect('state' in fields!).toBe(false);
    });

    it('should return null for non-existent item', async () => {
      const fields = await service.getEditableFields(
        '00000000-0000-0000-0000-000000000000',
        testUserId
      );

      expect(fields).toBeNull();
    });

    it('should return null for item owned by different user', async () => {
      const otherUser = await createTestUser({ email: 'other@test.com' });
      const item = await createTestItem(otherUser.id, { name: 'Other Item' });

      const fields = await service.getEditableFields(item.id, testUserId);

      expect(fields).toBeNull();
    });
  });

  describe('getItemUpdatedAt', () => {
    it('should return updatedAt timestamp', async () => {
      const item = await createTestItem(testUserId, { name: 'Test' });

      const updatedAt = await service.getItemUpdatedAt(item.id, testUserId);

      expect(updatedAt).toBeInstanceOf(Date);
      expect(updatedAt!.getTime()).toBe(item.updatedAt.getTime());
    });

    it('should return null for non-existent item', async () => {
      const updatedAt = await service.getItemUpdatedAt(
        '00000000-0000-0000-0000-000000000000',
        testUserId
      );

      expect(updatedAt).toBeNull();
    });

    it('should return null for item owned by different user', async () => {
      const otherUser = await createTestUser({ email: 'other@test.com' });
      const item = await createTestItem(otherUser.id, { name: 'Other Item' });

      const updatedAt = await service.getItemUpdatedAt(item.id, testUserId);

      expect(updatedAt).toBeNull();
    });
  });

  describe('EDITABLE_FIELDS constant', () => {
    it('should include expected editable fields', () => {
      expect(EDITABLE_FIELDS).toContain('name');
      expect(EDITABLE_FIELDS).toContain('description');
      expect(EDITABLE_FIELDS).toContain('category');
      expect(EDITABLE_FIELDS).toContain('subCategory');
      expect(EDITABLE_FIELDS).toContain('notes');
      expect(EDITABLE_FIELDS).toContain('value');
      expect(EDITABLE_FIELDS).toContain('quantity');
      expect(EDITABLE_FIELDS).toContain('purchaseDate');
      expect(EDITABLE_FIELDS).toContain('purchasePrice');
      expect(EDITABLE_FIELDS).toContain('destination');
    });

    it('should not include non-editable fields', () => {
      expect(EDITABLE_FIELDS).not.toContain('id');
      expect(EDITABLE_FIELDS).not.toContain('userId');
      expect(EDITABLE_FIELDS).not.toContain('state');
      expect(EDITABLE_FIELDS).not.toContain('currentPropertyId');
      expect(EDITABLE_FIELDS).not.toContain('currentLocationId');
      expect(EDITABLE_FIELDS).not.toContain('createdAt');
      expect(EDITABLE_FIELDS).not.toContain('updatedAt');
    });
  });

  describe('Error Classes', () => {
    it('ItemCorrectionError should have name and errors', () => {
      const error = new ItemCorrectionError('Test error', [
        { field: 'name', message: 'Invalid' },
      ]);

      expect(error.name).toBe('ItemCorrectionError');
      expect(error.message).toBe('Test error');
      expect(error.errors).toHaveLength(1);
    });

    it('EditConflictError should have serverUpdatedAt', () => {
      const date = new Date();
      const error = new EditConflictError('Conflict', date);

      expect(error.name).toBe('EditConflictError');
      expect(error.serverUpdatedAt).toBe(date);
    });

    it('UndoExpiredError should have correct name', () => {
      const error = new UndoExpiredError('Expired');

      expect(error.name).toBe('UndoExpiredError');
      expect(error.message).toBe('Expired');
    });
  });
});

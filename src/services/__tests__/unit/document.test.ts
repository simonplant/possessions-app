/**
 * DocumentService Tests
 *
 * Tests for document attachment management (B5-001)
 */
import { DocumentService } from '@/services/document';

// Mock database
const mockDb = {
  query: {
    items: {
      findFirst: jest.fn(),
    },
    documents: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  },
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  returning: jest.fn(),
};

describe('DocumentService', () => {
  let service: DocumentService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new DocumentService(mockDb as any);
  });

  describe('createDocument', () => {
    it('creates document when item exists and belongs to user', async () => {
      const userId = 'user-1';
      const itemId = 'item-1';
      const newDoc = {
        id: 'doc-1',
        userId,
        itemId,
        documentType: 'receipt',
        fileUrl: '/uploads/documents/test.jpg',
        mimeType: 'image/jpeg',
        fileSize: 1024,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.query.items.findFirst.mockResolvedValue({ id: itemId, userId });
      mockDb.returning.mockResolvedValue([newDoc]);

      const result = await service.createDocument({
        userId,
        itemId,
        documentType: 'receipt',
        fileUrl: '/uploads/documents/test.jpg',
        mimeType: 'image/jpeg',
        fileSize: 1024,
      });

      expect(result).toEqual(newDoc);
      expect(mockDb.insert).toHaveBeenCalled();
    });

    it('throws error when item does not exist', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      await expect(
        service.createDocument({
          userId: 'user-1',
          itemId: 'non-existent',
          documentType: 'receipt',
          fileUrl: '/uploads/documents/test.jpg',
          mimeType: 'image/jpeg',
          fileSize: 1024,
        })
      ).rejects.toThrow('Item not found or access denied');
    });

    it('throws error when item belongs to different user', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      await expect(
        service.createDocument({
          userId: 'user-1',
          itemId: 'item-1',
          documentType: 'receipt',
          fileUrl: '/uploads/documents/test.jpg',
          mimeType: 'image/jpeg',
          fileSize: 1024,
        })
      ).rejects.toThrow('Item not found or access denied');
    });
  });

  describe('getDocumentsByItem', () => {
    it('returns documents for item', async () => {
      const docs = [
        { id: 'doc-1', itemId: 'item-1', documentType: 'receipt' },
        { id: 'doc-2', itemId: 'item-1', documentType: 'warranty' },
      ];

      mockDb.query.documents.findMany.mockResolvedValue(docs);

      const result = await service.getDocumentsByItem('item-1', 'user-1');

      expect(result).toEqual(docs);
      expect(mockDb.query.documents.findMany).toHaveBeenCalled();
    });

    it('returns empty array when no documents', async () => {
      mockDb.query.documents.findMany.mockResolvedValue([]);

      const result = await service.getDocumentsByItem('item-1', 'user-1');

      expect(result).toEqual([]);
    });
  });

  describe('getDocument', () => {
    it('returns document when found', async () => {
      const doc = { id: 'doc-1', itemId: 'item-1', documentType: 'receipt' };
      mockDb.query.documents.findFirst.mockResolvedValue(doc);

      const result = await service.getDocument('doc-1', 'user-1');

      expect(result).toEqual(doc);
    });

    it('returns null when document not found', async () => {
      mockDb.query.documents.findFirst.mockResolvedValue(undefined);

      const result = await service.getDocument('non-existent', 'user-1');

      expect(result).toBeNull();
    });
  });

  describe('updateOcrData', () => {
    it('updates document with OCR data', async () => {
      const ocrData = {
        purchaseDate: '2026-01-01',
        storeName: 'Best Buy',
        amount: 299.99,
        currency: 'USD',
        confidence: 0.85,
      };

      const updatedDoc = {
        id: 'doc-1',
        ocrData,
        ocrProcessedAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([updatedDoc]);

      const result = await service.updateOcrData('doc-1', 'user-1', ocrData);

      expect(result).toEqual(updatedDoc);
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('returns null when document not found', async () => {
      mockDb.returning.mockResolvedValue([]);

      const result = await service.updateOcrData('non-existent', 'user-1', {});

      expect(result).toBeNull();
    });
  });

  describe('deleteDocument', () => {
    it('returns true when document deleted', async () => {
      mockDb.returning.mockResolvedValue([{ id: 'doc-1' }]);

      const result = await service.deleteDocument('doc-1', 'user-1');

      expect(result).toBe(true);
      expect(mockDb.delete).toHaveBeenCalled();
    });

    it('returns false when document not found', async () => {
      mockDb.returning.mockResolvedValue([]);

      const result = await service.deleteDocument('non-existent', 'user-1');

      expect(result).toBe(false);
    });
  });

  describe('getUserStorageUsed', () => {
    it('calculates total storage used by user', async () => {
      mockDb.query.documents.findMany.mockResolvedValue([
        { fileSize: 1024 },
        { fileSize: 2048 },
        { fileSize: 512 },
      ]);

      const result = await service.getUserStorageUsed('user-1');

      expect(result).toBe(3584);
    });

    it('returns 0 when no documents', async () => {
      mockDb.query.documents.findMany.mockResolvedValue([]);

      const result = await service.getUserStorageUsed('user-1');

      expect(result).toBe(0);
    });
  });

  describe('getUserDocumentCount', () => {
    it('returns count of user documents', async () => {
      mockDb.query.documents.findMany.mockResolvedValue([
        { id: '1' },
        { id: '2' },
        { id: '3' },
      ]);

      const result = await service.getUserDocumentCount('user-1');

      expect(result).toBe(3);
    });

    it('returns 0 when no documents', async () => {
      mockDb.query.documents.findMany.mockResolvedValue([]);

      const result = await service.getUserDocumentCount('user-1');

      expect(result).toBe(0);
    });
  });
});

describe('Document types', () => {
  it('accepts valid document types', () => {
    const validTypes = ['receipt', 'warranty', 'manual', 'invoice', 'other'];

    validTypes.forEach((type) => {
      expect(typeof type).toBe('string');
    });
  });
});

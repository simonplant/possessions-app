/**
 * ItemShareService Tests
 * D5-001: Single item share - Proof for buyer/insurer
 */
import { ItemShareService } from '@/services/item-share';

// Mock database - use self-reference for chaining
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb: any = {
  query: {
    items: {
      findFirst: jest.fn(),
    },
    itemShares: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    documents: {
      findMany: jest.fn(),
    },
  },
  returning: jest.fn(),
  // Chain methods are set up below
};

// Set up fluent interface - each method returns mockDb
mockDb.insert = jest.fn().mockImplementation(() => mockDb);
mockDb.update = jest.fn().mockImplementation(() => mockDb);
mockDb.set = jest.fn().mockImplementation(() => mockDb);
mockDb.values = jest.fn().mockImplementation(() => mockDb);
mockDb.where = jest.fn().mockImplementation(() => mockDb);

// Mock jspdf
jest.mock('jspdf', () => ({
  jsPDF: jest.fn().mockImplementation(() => ({
    setFontSize: jest.fn(),
    setFont: jest.fn(),
    setTextColor: jest.fn(),
    setDrawColor: jest.fn(),
    text: jest.fn(),
    line: jest.fn(),
    splitTextToSize: jest.fn().mockReturnValue(['test line']),
    addPage: jest.fn(),
    setPage: jest.fn(),
    getNumberOfPages: jest.fn().mockReturnValue(1),
    autoTable: jest.fn().mockReturnThis(),
    lastAutoTable: { finalY: 100 },
    output: jest.fn().mockReturnValue(new ArrayBuffer(100)),
    internal: {
      pageSize: {
        getWidth: jest.fn().mockReturnValue(210),
        getHeight: jest.fn().mockReturnValue(297),
      },
    },
  })),
}));

// Mock jspdf-autotable
jest.mock('jspdf-autotable', () => ({}));

describe('ItemShareService', () => {
  let service: ItemShareService;

  beforeEach(() => {
    jest.clearAllMocks();
    // Re-setup the chainable methods in case they were lost
    mockDb.returning = jest.fn();
    mockDb.insert = jest.fn().mockImplementation(() => mockDb);
    mockDb.update = jest.fn().mockImplementation(() => mockDb);
    mockDb.set = jest.fn().mockImplementation(() => mockDb);
    mockDb.values = jest.fn().mockImplementation(() => mockDb);
    mockDb.where = jest.fn().mockImplementation(() => mockDb);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new ItemShareService(mockDb as any);
  });

  describe('createShare', () => {
    const mockItem = {
      id: 'item-1',
      name: 'Test Item',
      userId: 'user-1',
    };

    const mockShare = {
      id: 'share-1',
      shareCode: 'ABC123DEFGHI',
      userId: 'user-1',
      itemId: 'item-1',
      expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
      isActive: true,
      viewCount: 0,
    };

    beforeEach(() => {
      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.returning.mockResolvedValue([mockShare]);
    });

    it('creates a share with default options', async () => {
      const result = await service.createShare({
        itemId: 'item-1',
        userId: 'user-1',
      });

      expect(result.shareCode).toBe(mockShare.shareCode);
      expect(result.isActive).toBe(true);
      expect(mockDb.insert).toHaveBeenCalled();
    });

    it('throws error if item not found', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      await expect(
        service.createShare({
          itemId: 'nonexistent',
          userId: 'user-1',
        })
      ).rejects.toThrow('Item not found');
    });

    it('creates share with custom purpose', async () => {
      const result = await service.createShare({
        itemId: 'item-1',
        userId: 'user-1',
        purpose: 'insurer',
      });

      expect(result).toBeDefined();
      expect(mockDb.insert).toHaveBeenCalled();
    });

    it('creates share with custom expiration', async () => {
      const result = await service.createShare({
        itemId: 'item-1',
        userId: 'user-1',
        expiresInHours: 168, // 1 week
      });

      expect(result).toBeDefined();
      expect(mockDb.insert).toHaveBeenCalled();
    });
  });

  describe('getShareByCode', () => {
    it('returns share when found', async () => {
      const mockShare = {
        id: 'share-1',
        shareCode: 'ABC123',
        isActive: true,
      };
      mockDb.query.itemShares.findFirst.mockResolvedValue(mockShare);

      const result = await service.getShareByCode('ABC123');

      expect(result).toEqual(mockShare);
    });

    it('returns null when not found', async () => {
      mockDb.query.itemShares.findFirst.mockResolvedValue(null);

      const result = await service.getShareByCode('NOTFOUND');

      expect(result).toBeNull();
    });
  });

  describe('accessShare', () => {
    const now = new Date();
    const futureDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const pastDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const mockShare = {
      id: 'share-1',
      shareCode: 'ABC123',
      itemId: 'item-1',
      userId: 'user-1',
      isActive: true,
      revokedAt: null,
      expiresAt: futureDate,
      viewCount: 0,
      maxViews: null,
      includePhotos: true,
      includeValue: true,
      includeLocation: false,
      purpose: 'buyer',
      createdAt: now,
    };

    const mockItem = {
      id: 'item-1',
      name: 'Test Item',
      description: 'A test item',
      category: 'Electronics',
      subCategory: 'Phone',
      value: '500',
      condition: 'good',
      images: ['https://example.com/image.jpg'],
      purchaseDate: '2024-01-01',
      purchasePrice: '450',
      currentValue: '500',
      createdAt: now,
      lastVerifiedAt: null,
      currentLocation: null,
      currentArea: null,
      currentContainer: null,
    };

    beforeEach(() => {
      mockDb.query.itemShares.findFirst.mockResolvedValue(mockShare);
      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.update.mockReturnThis();
      mockDb.set.mockReturnThis();
      mockDb.where.mockResolvedValue({ rowCount: 1 });
    });

    it('returns shared data and increments view count', async () => {
      const result = await service.accessShare('ABC123');

      expect(result).not.toBeNull();
      expect(result?.item.name).toBe('Test Item');
      expect(result?.item.value).toBe('500');
      expect(result?.share.purpose).toBe('buyer');
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('returns null for inactive share', async () => {
      mockDb.query.itemShares.findFirst.mockResolvedValue({
        ...mockShare,
        isActive: false,
      });

      const result = await service.accessShare('ABC123');

      expect(result).toBeNull();
    });

    it('returns null for revoked share', async () => {
      mockDb.query.itemShares.findFirst.mockResolvedValue({
        ...mockShare,
        revokedAt: now,
      });

      const result = await service.accessShare('ABC123');

      expect(result).toBeNull();
    });

    it('returns null for expired share', async () => {
      mockDb.query.itemShares.findFirst.mockResolvedValue({
        ...mockShare,
        expiresAt: pastDate,
      });

      const result = await service.accessShare('ABC123');

      expect(result).toBeNull();
    });

    it('returns null when max views reached', async () => {
      mockDb.query.itemShares.findFirst.mockResolvedValue({
        ...mockShare,
        maxViews: 5,
        viewCount: 5,
      });

      const result = await service.accessShare('ABC123');

      expect(result).toBeNull();
    });

    it('hides value when includeValue is false', async () => {
      mockDb.query.itemShares.findFirst.mockResolvedValue({
        ...mockShare,
        includeValue: false,
      });

      const result = await service.accessShare('ABC123');

      expect(result?.item.value).toBeNull();
      expect(result?.item.purchasePrice).toBeNull();
      expect(result?.item.currentValue).toBeNull();
    });

    it('hides photos when includePhotos is false', async () => {
      mockDb.query.itemShares.findFirst.mockResolvedValue({
        ...mockShare,
        includePhotos: false,
      });

      const result = await service.accessShare('ABC123');

      expect(result?.item.images).toBeNull();
    });

    it('includes location when includeLocation is true', async () => {
      mockDb.query.itemShares.findFirst.mockResolvedValue({
        ...mockShare,
        includeLocation: true,
      });
      mockDb.query.items.findFirst.mockResolvedValue({
        ...mockItem,
        currentLocation: { name: 'Home' },
        currentArea: { name: 'Living Room' },
        currentContainer: { name: 'Box 1' },
      });

      const result = await service.accessShare('ABC123');

      expect(result?.location).toBeDefined();
      expect(result?.location?.name).toBe('Home');
      expect(result?.location?.area).toBe('Living Room');
      expect(result?.location?.container).toBe('Box 1');
    });
  });

  describe('revokeShare', () => {
    it('revokes a share successfully', async () => {
      // Mock the chain: update().set().where().returning()
      mockDb.returning.mockResolvedValue([{ id: 'share-1' }]);

      const result = await service.revokeShare('share-1', 'user-1');

      expect(result).toBe(true);
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('returns false when share not found or not owned', async () => {
      // Mock empty result (share not found)
      mockDb.returning.mockResolvedValue([]);

      const result = await service.revokeShare('share-1', 'wrong-user');

      expect(result).toBe(false);
    });
  });

  describe('getUserShares', () => {
    it('returns all shares for a user', async () => {
      const mockShares = [
        { id: 'share-1', shareCode: 'ABC', userId: 'user-1' },
        { id: 'share-2', shareCode: 'DEF', userId: 'user-1' },
      ];
      mockDb.query.itemShares.findMany.mockResolvedValue(mockShares);

      const result = await service.getUserShares('user-1');

      expect(result).toHaveLength(2);
      expect(result[0].shareCode).toBe('ABC');
    });
  });

  describe('getItemShares', () => {
    it('returns all shares for an item', async () => {
      const mockShares = [
        { id: 'share-1', shareCode: 'ABC', itemId: 'item-1' },
      ];
      mockDb.query.itemShares.findMany.mockResolvedValue(mockShares);

      const result = await service.getItemShares('item-1', 'user-1');

      expect(result).toHaveLength(1);
    });
  });

  describe('getActiveItemShares', () => {
    it('returns only active non-expired shares', async () => {
      const mockShares = [
        { id: 'share-1', shareCode: 'ABC', isActive: true },
      ];
      mockDb.query.itemShares.findMany.mockResolvedValue(mockShares);

      const result = await service.getActiveItemShares('item-1', 'user-1');

      expect(result).toHaveLength(1);
    });
  });

  describe('generateItemPDF', () => {
    const mockItem = {
      id: 'item-1',
      name: 'Test Item',
      description: 'A test item description',
      category: 'Electronics',
      subCategory: 'Phone',
      value: '500',
      condition: 'good',
      state: 'ACTIVE',
      quantity: '1',
      images: ['https://example.com/image.jpg'],
      purchaseDate: '2024-01-01',
      purchasePrice: '450',
      currentValue: '500',
      notes: 'Some notes',
      createdAt: new Date(),
      updatedAt: new Date(),
      lastVerifiedAt: null,
      currentLocation: { name: 'Home', type: 'home' },
      currentArea: { name: 'Living Room' },
      currentContainer: { name: 'Box 1' },
    };

    beforeEach(() => {
      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.query.documents.findMany.mockResolvedValue([]);
    });

    it('generates a PDF for an item', async () => {
      const result = await service.generateItemPDF('item-1', 'user-1');

      expect(result).toBeInstanceOf(ArrayBuffer);
    });

    it('throws error if item not found', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      await expect(
        service.generateItemPDF('nonexistent', 'user-1')
      ).rejects.toThrow('Item not found');
    });

    it('includes documents in PDF when available', async () => {
      mockDb.query.documents.findMany.mockResolvedValue([
        {
          id: 'doc-1',
          documentType: 'receipt',
          fileName: 'receipt.pdf',
          createdAt: new Date(),
        },
      ]);

      const result = await service.generateItemPDF('item-1', 'user-1');

      expect(result).toBeInstanceOf(ArrayBuffer);
    });
  });
});

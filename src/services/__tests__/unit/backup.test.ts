/**
 * Backup Service Unit Tests
 * K3-001: Local backup - Full data backup to device
 */

import {
  BackupService,
  BACKUP_SCHEMA_VERSION,
  BackupData,
  BackupMetadata,
  RestoreOptions,
} from '@/services/backup';

// Mock the database
const mockFindMany = jest.fn();
const mockFindFirst = jest.fn();
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
const mockSelect = jest.fn();
const mockFrom = jest.fn();
const mockWhere = jest.fn();
const mockInnerJoin = jest.fn();
const mockValues = jest.fn();
const mockReturning = jest.fn();
const mockSet = jest.fn();

const mockDb = {
  query: {
    locations: { findMany: mockFindMany, findFirst: mockFindFirst },
    areas: { findMany: mockFindMany, findFirst: mockFindFirst },
    containers: { findMany: mockFindMany, findFirst: mockFindFirst },
    items: { findMany: mockFindMany, findFirst: mockFindFirst },
    itemHistory: { findMany: mockFindMany },
    valuations: { findMany: mockFindMany },
    insurancePolicies: { findMany: mockFindMany },
    itemInsurance: { findMany: mockFindMany },
    documents: { findMany: mockFindMany },
    movingProjects: { findMany: mockFindMany },
    movingTasks: { findMany: mockFindMany },
  },
  select: mockSelect,
  insert: mockInsert,
  update: mockUpdate,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

// Setup mock chain
mockSelect.mockReturnValue({ from: mockFrom });
mockFrom.mockReturnValue({ where: mockWhere, innerJoin: mockInnerJoin });
mockWhere.mockReturnValue({ where: mockWhere });
mockInnerJoin.mockReturnValue({ where: mockWhere });
mockInsert.mockReturnValue({ values: mockValues });
mockValues.mockReturnValue({ returning: mockReturning });
mockUpdate.mockReturnValue({ set: mockSet });
mockSet.mockReturnValue({ where: mockWhere });

describe('BackupService', () => {
  let service: BackupService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFindMany.mockReset();
    mockFindFirst.mockReset();
    mockWhere.mockReset();
    mockReturning.mockReset();
    service = new BackupService(mockDb);
  });

  describe('BACKUP_SCHEMA_VERSION', () => {
    it('should have a defined version string', () => {
      expect(BACKUP_SCHEMA_VERSION).toBeDefined();
      expect(typeof BACKUP_SCHEMA_VERSION).toBe('string');
    });

    it('should follow semver format', () => {
      expect(BACKUP_SCHEMA_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    });
  });

  describe('getBackupEstimate', () => {
    it('should return counts for all entity types', async () => {
      mockWhere
        .mockResolvedValueOnce([{ count: 5 }]) // locations
        .mockResolvedValueOnce([{ count: 10 }]) // areas
        .mockResolvedValueOnce([{ count: 3 }]) // containers
        .mockResolvedValueOnce([{ count: 50 }]) // items
        .mockResolvedValueOnce([{ count: 200 }]); // history

      const estimate = await service.getBackupEstimate('user-123');

      expect(estimate.locationCount).toBe(5);
      expect(estimate.areaCount).toBe(10);
      expect(estimate.containerCount).toBe(3);
      expect(estimate.itemCount).toBe(50);
      expect(estimate.historyCount).toBe(200);
    });

    it('should calculate estimated size in bytes', async () => {
      mockWhere
        .mockResolvedValueOnce([{ count: 10 }]) // locations
        .mockResolvedValueOnce([{ count: 20 }]) // areas
        .mockResolvedValueOnce([{ count: 5 }]) // containers
        .mockResolvedValueOnce([{ count: 100 }]) // items
        .mockResolvedValueOnce([{ count: 500 }]); // history

      const estimate = await service.getBackupEstimate('user-123');

      expect(estimate.estimatedSizeBytes).toBeGreaterThan(0);
    });

    it('should format size as human-readable string', async () => {
      mockWhere
        .mockResolvedValueOnce([{ count: 100 }])
        .mockResolvedValueOnce([{ count: 200 }])
        .mockResolvedValueOnce([{ count: 50 }])
        .mockResolvedValueOnce([{ count: 1000 }])
        .mockResolvedValueOnce([{ count: 5000 }]);

      const estimate = await service.getBackupEstimate('user-123');

      expect(estimate.estimatedSizeFormatted).toMatch(/\d+(\.\d+)? (Bytes|KB|MB|GB)/);
    });

    it('should handle empty inventory', async () => {
      mockWhere
        .mockResolvedValueOnce([{ count: 0 }])
        .mockResolvedValueOnce([{ count: 0 }])
        .mockResolvedValueOnce([{ count: 0 }])
        .mockResolvedValueOnce([{ count: 0 }])
        .mockResolvedValueOnce([{ count: 0 }]);

      const estimate = await service.getBackupEstimate('user-123');

      expect(estimate.itemCount).toBe(0);
      expect(estimate.locationCount).toBe(0);
      expect(estimate.estimatedSizeFormatted).toBe('0 Bytes');
    });
  });

  describe('createBackup', () => {
    const mockLocation = {
      id: 'loc-1',
      userId: 'user-123',
      name: 'Home',
      type: 'home',
      address: '123 Main St',
      notes: null,
      facilityName: null,
      unitNumber: null,
      accessCode: null,
      monthlyCost: null,
      costStartDate: null,
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-01-01'),
    };

    const mockArea = {
      id: 'area-1',
      locationId: 'loc-1',
      name: 'Living Room',
      type: 'room',
      description: null,
      floor: '1st',
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-01-01'),
    };

    const mockContainer = {
      id: 'container-1',
      userId: 'user-123',
      name: 'Box 1',
      type: 'box',
      description: null,
      currentLocationId: 'loc-1',
      currentAreaId: 'area-1',
      label: 'BOX-001',
      externalId: null,
      nfcTagId: null,
      isSealed: false,
      isPacked: false,
      externalPhotoUrl: null,
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-01-01'),
    };

    const mockItem = {
      id: 'item-1',
      userId: 'user-123',
      name: 'Laptop',
      description: 'MacBook Pro',
      category: 'Electronics',
      subCategory: 'Computers',
      currentLocationId: 'loc-1',
      currentAreaId: 'area-1',
      currentContainerId: null,
      state: 'ACTIVE',
      quantity: '1',
      value: '2000.00',
      condition: 'excellent',
      conditionPhotos: [],
      dimensions: { length: 14, width: 10, height: 1, unit: 'in' },
      weight: { value: 4.5, unit: 'lbs' },
      images: ['https://example.com/photo1.jpg'],
      aiExtractedData: null,
      purchaseDate: '2024-01-15',
      purchasePrice: '2499.00',
      currentValue: '2000.00',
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
      lastVerifiedAt: new Date('2024-06-01'),
      verificationDueAt: null,
      stalenessScore: 0,
      needsReview: false,
      lastAccessedAt: null,
      createdAt: new Date('2024-01-15'),
      updatedAt: new Date('2024-06-01'),
    };

    beforeEach(() => {
      // Setup default mock responses for empty data
      mockFindMany.mockResolvedValue([]);
    });

    it('should create backup with metadata', async () => {
      mockFindMany
        .mockResolvedValueOnce([mockLocation]) // locations
        .mockResolvedValueOnce([mockContainer]) // containers
        .mockResolvedValueOnce([mockItem]) // items
        .mockResolvedValueOnce([mockArea]) // areas
        .mockResolvedValueOnce([]) // history
        .mockResolvedValueOnce([]) // valuations
        .mockResolvedValueOnce([]) // documents
        .mockResolvedValueOnce([]) // insurance policies
        .mockResolvedValueOnce([]) // moving projects
        .mockResolvedValueOnce([]) // item insurance
        .mockResolvedValueOnce([]); // moving tasks

      const backup = await service.createBackup('user-123');

      expect(backup.metadata).toBeDefined();
      expect(backup.metadata.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
      expect(backup.metadata.exportDate).toBeDefined();
      expect(backup.metadata.exportedBy).toBe('user-123');
    });

    it('should include all locations', async () => {
      mockFindMany
        .mockResolvedValueOnce([mockLocation])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([mockArea])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const backup = await service.createBackup('user-123');

      expect(backup.locations).toHaveLength(1);
      expect(backup.locations[0].name).toBe('Home');
      expect(backup.locations[0].type).toBe('home');
    });

    it('should include all items with proper field mapping', async () => {
      mockFindMany
        .mockResolvedValueOnce([mockLocation])
        .mockResolvedValueOnce([mockContainer])
        .mockResolvedValueOnce([mockItem])
        .mockResolvedValueOnce([mockArea])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const backup = await service.createBackup('user-123');

      expect(backup.items).toHaveLength(1);
      expect(backup.items[0].name).toBe('Laptop');
      expect((backup.items[0].images as string[])).toContain('https://example.com/photo1.jpg');
    });

    it('should count total photos from all items', async () => {
      const itemWithPhotos = {
        ...mockItem,
        images: ['photo1.jpg', 'photo2.jpg', 'photo3.jpg'],
      };

      mockFindMany
        .mockResolvedValueOnce([mockLocation])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([itemWithPhotos])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const backup = await service.createBackup('user-123');

      expect(backup.metadata.totalPhotos).toBe(3);
    });

    it('should convert dates to ISO strings', async () => {
      mockFindMany
        .mockResolvedValueOnce([mockLocation])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([mockItem])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const backup = await service.createBackup('user-123');

      expect(backup.items[0].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(backup.items[0].updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    it('should handle empty inventory', async () => {
      mockFindMany.mockResolvedValue([]);

      const backup = await service.createBackup('user-123');

      expect(backup.locations).toHaveLength(0);
      expect(backup.items).toHaveLength(0);
      expect(backup.metadata.itemCount).toBe(0);
    });
  });

  describe('validateBackup', () => {
    const validBackup: BackupData = {
      metadata: {
        schemaVersion: '1.0.0',
        exportDate: '2024-06-15T10:00:00.000Z',
        exportedBy: 'user-123',
        appVersion: '1.0.0',
        itemCount: 1,
        locationCount: 1,
        containerCount: 0,
        photoStrategy: 'urls',
        totalPhotos: 1,
      },
      locations: [
        {
          id: 'loc-1',
          name: 'Home',
          type: 'home',
        },
      ],
      areas: [],
      containers: [],
      items: [
        {
          id: 'item-1',
          name: 'Test Item',
          state: 'ACTIVE',
        },
      ],
      itemHistory: [],
      valuations: [],
      insurancePolicies: [],
      itemInsurance: [],
      documents: [],
      movingProjects: [],
      movingTasks: [],
    };

    it('should validate a correct backup file', () => {
      const result = service.validateBackup(validBackup);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject null data', () => {
      const result = service.validateBackup(null);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Invalid backup data format');
    });

    it('should reject non-object data', () => {
      const result = service.validateBackup('invalid');

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Invalid backup data format');
    });

    it('should detect missing metadata', () => {
      const invalidBackup = { ...validBackup, metadata: undefined };
      const result = service.validateBackup(invalidBackup);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Missing or invalid metadata');
    });

    it('should detect missing schema version', () => {
      const invalidBackup = {
        ...validBackup,
        metadata: { ...validBackup.metadata, schemaVersion: undefined },
      };
      const result = service.validateBackup(invalidBackup);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Missing schema version');
    });

    it('should detect missing export date', () => {
      const invalidBackup = {
        ...validBackup,
        metadata: { ...validBackup.metadata, exportDate: undefined },
      };
      const result = service.validateBackup(invalidBackup);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Missing export date');
    });

    it('should detect missing required arrays', () => {
      const invalidBackup = {
        metadata: validBackup.metadata,
        // Missing locations, areas, containers, items
      };
      const result = service.validateBackup(invalidBackup);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Missing or invalid locations array');
      expect(result.errors).toContain('Missing or invalid items array');
    });

    it('should detect items without required fields', () => {
      const invalidBackup = {
        ...validBackup,
        items: [{ description: 'No id or name' }],
      };
      const result = service.validateBackup(invalidBackup);

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('missing id'))).toBe(true);
      expect(result.errors.some((e) => e.includes('missing name'))).toBe(true);
    });
  });

  describe('restoreFromBackup', () => {
    const validBackup: BackupData = {
      metadata: {
        schemaVersion: '1.0.0',
        exportDate: '2024-06-15T10:00:00.000Z',
        exportedBy: 'user-123',
        appVersion: '1.0.0',
        itemCount: 1,
        locationCount: 1,
        containerCount: 1,
        photoStrategy: 'urls',
        totalPhotos: 0,
      },
      locations: [
        {
          id: 'loc-1',
          name: 'Home',
          type: 'home',
          address: '123 Main St',
        },
      ],
      areas: [
        {
          id: 'area-1',
          locationId: 'loc-1',
          name: 'Living Room',
          type: 'room',
        },
      ],
      containers: [
        {
          id: 'container-1',
          name: 'Box 1',
          type: 'box',
          currentLocationId: 'loc-1',
          currentAreaId: 'area-1',
        },
      ],
      items: [
        {
          id: 'item-1',
          name: 'Test Item',
          description: 'A test item',
          category: 'Electronics',
          currentLocationId: 'loc-1',
          currentAreaId: 'area-1',
          currentContainerId: 'container-1',
          state: 'ACTIVE',
          images: ['photo.jpg'],
        },
      ],
      itemHistory: [],
      valuations: [],
      insurancePolicies: [],
      itemInsurance: [],
      documents: [],
      movingProjects: [],
      movingTasks: [],
    };

    const defaultOptions: RestoreOptions = {
      mergeStrategy: 'skip_existing',
      restoreHistory: true,
      restoreValuations: true,
      restoreInsurance: true,
      restoreDocuments: true,
      restoreMovingProjects: true,
    };

    beforeEach(() => {
      // Default: no existing data
      mockFindFirst.mockResolvedValue(null);
      mockReturning.mockResolvedValue([{ id: 'new-id' }]);
    });

    it('should restore locations', async () => {
      const result = await service.restoreFromBackup('user-456', validBackup, defaultOptions);

      expect(result.locationsRestored).toBe(1);
      expect(mockInsert).toHaveBeenCalled();
    });

    it('should restore areas with remapped location IDs', async () => {
      mockReturning
        .mockResolvedValueOnce([{ id: 'new-loc-1' }]) // location
        .mockResolvedValueOnce([{ id: 'new-area-1' }]) // area
        .mockResolvedValueOnce([{ id: 'new-container-1' }]) // container
        .mockResolvedValueOnce([{ id: 'new-item-1' }]); // item

      const result = await service.restoreFromBackup('user-456', validBackup, defaultOptions);

      expect(result.areasRestored).toBe(1);
    });

    it('should restore containers with remapped location and area IDs', async () => {
      mockReturning
        .mockResolvedValueOnce([{ id: 'new-loc-1' }])
        .mockResolvedValueOnce([{ id: 'new-area-1' }])
        .mockResolvedValueOnce([{ id: 'new-container-1' }])
        .mockResolvedValueOnce([{ id: 'new-item-1' }]);

      const result = await service.restoreFromBackup('user-456', validBackup, defaultOptions);

      expect(result.containersRestored).toBe(1);
    });

    it('should restore items with remapped foreign keys', async () => {
      mockReturning
        .mockResolvedValueOnce([{ id: 'new-loc-1' }])
        .mockResolvedValueOnce([{ id: 'new-area-1' }])
        .mockResolvedValueOnce([{ id: 'new-container-1' }])
        .mockResolvedValueOnce([{ id: 'new-item-1' }]);

      const result = await service.restoreFromBackup('user-456', validBackup, defaultOptions);

      expect(result.itemsRestored).toBe(1);
    });

    it('should skip existing items when mergeStrategy is skip_existing', async () => {
      // Location exists
      mockFindFirst
        .mockResolvedValueOnce({ id: 'existing-loc-1', name: 'Home' }) // location exists
        .mockResolvedValueOnce({ id: 'existing-area-1', name: 'Living Room' }) // area exists
        .mockResolvedValueOnce({ id: 'existing-container-1', name: 'Box 1' }) // container exists
        .mockResolvedValueOnce({ id: 'existing-item-1', name: 'Test Item' }); // item exists

      const result = await service.restoreFromBackup('user-456', validBackup, {
        ...defaultOptions,
        mergeStrategy: 'skip_existing',
      });

      expect(result.itemsSkipped).toBe(1);
      expect(result.itemsRestored).toBe(0);
    });

    it('should update existing items when mergeStrategy is merge', async () => {
      mockFindFirst
        .mockResolvedValueOnce(null) // location doesn't exist
        .mockResolvedValueOnce(null) // area doesn't exist
        .mockResolvedValueOnce(null) // container doesn't exist
        .mockResolvedValueOnce({ id: 'existing-item-1', name: 'Test Item' }); // item exists

      mockReturning
        .mockResolvedValueOnce([{ id: 'new-loc-1' }])
        .mockResolvedValueOnce([{ id: 'new-area-1' }])
        .mockResolvedValueOnce([{ id: 'new-container-1' }]);

      mockWhere.mockResolvedValueOnce(undefined); // update result

      const result = await service.restoreFromBackup('user-456', validBackup, {
        ...defaultOptions,
        mergeStrategy: 'merge',
      });

      expect(result.itemsRestored).toBe(1);
    });

    it('should return success when no errors occur', async () => {
      mockReturning
        .mockResolvedValueOnce([{ id: 'new-loc-1' }])
        .mockResolvedValueOnce([{ id: 'new-area-1' }])
        .mockResolvedValueOnce([{ id: 'new-container-1' }])
        .mockResolvedValueOnce([{ id: 'new-item-1' }]);

      const result = await service.restoreFromBackup('user-456', validBackup, defaultOptions);

      expect(result.success).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should collect errors during restore', async () => {
      mockReturning.mockRejectedValueOnce(new Error('Database error'));

      const result = await service.restoreFromBackup('user-456', validBackup, defaultOptions);

      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain('Failed to restore location');
    });

    it('should handle backup with history when restoreHistory is true', async () => {
      const backupWithHistory: BackupData = {
        ...validBackup,
        itemHistory: [
          {
            id: 'hist-1',
            itemId: 'item-1',
            eventType: 'CREATED',
            previousState: null,
            newState: 'ACTIVE',
            fromLocationId: null,
            toLocationId: 'loc-1',
            fromAreaId: null,
            toAreaId: null,
            fromContainerId: null,
            toContainerId: null,
            actorId: 'user-123',
            notes: null,
            evidencePhotoUrl: null,
            metadata: null,
            createdAt: '2024-01-01T00:00:00.000Z',
          },
        ],
      };

      mockReturning
        .mockResolvedValueOnce([{ id: 'new-loc-1' }])
        .mockResolvedValueOnce([{ id: 'new-area-1' }])
        .mockResolvedValueOnce([{ id: 'new-container-1' }])
        .mockResolvedValueOnce([{ id: 'new-item-1' }])
        .mockResolvedValueOnce([{ id: 'new-hist-1' }]); // history

      const result = await service.restoreFromBackup('user-456', backupWithHistory, {
        ...defaultOptions,
        restoreHistory: true,
      });

      expect(result.success).toBe(true);
    });

    it('should skip history when restoreHistory is false', async () => {
      const backupWithHistory: BackupData = {
        ...validBackup,
        itemHistory: [
          {
            id: 'hist-1',
            itemId: 'item-1',
            eventType: 'CREATED',
            previousState: null,
            newState: 'ACTIVE',
            fromLocationId: null,
            toLocationId: 'loc-1',
            fromAreaId: null,
            toAreaId: null,
            fromContainerId: null,
            toContainerId: null,
            actorId: 'user-123',
            notes: null,
            evidencePhotoUrl: null,
            metadata: null,
            createdAt: '2024-01-01T00:00:00.000Z',
          },
        ],
      };

      mockReturning
        .mockResolvedValueOnce([{ id: 'new-loc-1' }])
        .mockResolvedValueOnce([{ id: 'new-area-1' }])
        .mockResolvedValueOnce([{ id: 'new-container-1' }])
        .mockResolvedValueOnce([{ id: 'new-item-1' }]);

      const historyInsertCalls = mockInsert.mock.calls.filter(
        (call) => call[0]?.name === 'itemHistory'
      );

      await service.restoreFromBackup('user-456', backupWithHistory, {
        ...defaultOptions,
        restoreHistory: false,
      });

      // Should not have any new history insert calls
      const newHistoryInsertCalls = mockInsert.mock.calls.filter(
        (call) => call[0]?.name === 'itemHistory'
      );
      expect(newHistoryInsertCalls.length).toBe(historyInsertCalls.length);
    });
  });

  describe('BackupMetadata interface', () => {
    it('should define all required properties', () => {
      const metadata: BackupMetadata = {
        schemaVersion: '1.0.0',
        exportDate: '2024-01-01T00:00:00.000Z',
        exportedBy: 'user-123',
        appVersion: '1.0.0',
        itemCount: 10,
        locationCount: 2,
        containerCount: 3,
        photoStrategy: 'urls',
        totalPhotos: 5,
      };

      expect(Object.keys(metadata).length).toBe(9);
    });
  });

  describe('RestoreOptions interface', () => {
    it('should define all option fields', () => {
      const options: RestoreOptions = {
        mergeStrategy: 'skip_existing',
        restoreHistory: true,
        restoreValuations: true,
        restoreInsurance: true,
        restoreDocuments: true,
        restoreMovingProjects: true,
      };

      expect(Object.keys(options).length).toBe(6);
    });
  });

  describe('Edge cases', () => {
    it('should handle items with null images array', async () => {
      const itemWithNullImages = {
        id: 'item-1',
        userId: 'user-123',
        name: 'No Photos',
        images: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFindMany
        .mockResolvedValueOnce([]) // locations
        .mockResolvedValueOnce([]) // containers
        .mockResolvedValueOnce([itemWithNullImages]) // items
        .mockResolvedValueOnce([]) // areas
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const backup = await service.createBackup('user-123');

      // The service stores null as-is, not converting to empty array
      expect(backup.metadata.totalPhotos).toBe(0);
    });

    it('should handle items with null timestamps', async () => {
      const itemWithNullTimestamps = {
        id: 'item-1',
        userId: 'user-123',
        name: 'Test',
        images: [],
        lastVerifiedAt: null,
        listedAt: null,
        soldAt: null,
        disposedAt: null,
        lastAccessedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockFindMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([itemWithNullTimestamps])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const backup = await service.createBackup('user-123');

      expect(backup.items[0].lastVerifiedAt).toBeNull();
      expect(backup.items[0].listedAt).toBeNull();
    });

    it('should handle areas with missing location reference during restore', async () => {
      const backupWithOrphanArea: BackupData = {
        metadata: {
          schemaVersion: '1.0.0',
          exportDate: '2024-01-01T00:00:00.000Z',
          exportedBy: 'user-123',
          appVersion: '1.0.0',
          itemCount: 0,
          locationCount: 0,
          containerCount: 0,
          photoStrategy: 'urls',
          totalPhotos: 0,
        },
        locations: [], // No locations
        areas: [
          {
            id: 'area-1',
            locationId: 'nonexistent-loc', // References missing location
            name: 'Orphan Area',
            type: 'room',
          },
        ],
        containers: [],
        items: [],
        itemHistory: [],
        valuations: [],
        insurancePolicies: [],
        itemInsurance: [],
        documents: [],
        movingProjects: [],
        movingTasks: [],
      };

      const result = await service.restoreFromBackup('user-456', backupWithOrphanArea, {
        mergeStrategy: 'skip_existing',
        restoreHistory: false,
        restoreValuations: false,
        restoreInsurance: false,
        restoreDocuments: false,
        restoreMovingProjects: false,
      });

      // Should report error for orphan area
      expect(result.errors.some((e) => e.includes('references missing location'))).toBe(true);
    });
  });
});

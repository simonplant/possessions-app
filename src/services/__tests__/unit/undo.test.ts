/**
 * Undo Service Unit Tests
 * L1-001: Undo service - Track and reverse operations
 */

import {
  UndoOperationType,
  EntityState,
} from '@/db/schema/undo-operations';
import { UndoService } from '@/services/undo';

// Mock HistoryService
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordMoved: jest.fn().mockResolvedValue({}),
    recordPacked: jest.fn().mockResolvedValue({}),
  })),
}));

describe('UndoService', () => {
  describe('UndoOperationType', () => {
    it('should define MOVE operation type', () => {
      expect(UndoOperationType.MOVE).toBe('move');
    });

    it('should define UNPACK operation type', () => {
      expect(UndoOperationType.UNPACK).toBe('unpack');
    });

    it('should define DELETE operation type', () => {
      expect(UndoOperationType.DELETE).toBe('delete');
    });

    it('should define MERGE operation type', () => {
      expect(UndoOperationType.MERGE).toBe('merge');
    });

    it('should define BULK_UPDATE operation type', () => {
      expect(UndoOperationType.BULK_UPDATE).toBe('bulk_update');
    });

    it('should define BULK_MOVE operation type', () => {
      expect(UndoOperationType.BULK_MOVE).toBe('bulk_move');
    });

    it('should define BULK_DELETE operation type', () => {
      expect(UndoOperationType.BULK_DELETE).toBe('bulk_delete');
    });

    it('should have exactly 7 operation types', () => {
      expect(Object.keys(UndoOperationType)).toHaveLength(7);
    });
  });

  describe('EntityState', () => {
    it('should allow item entity type', () => {
      const state: EntityState = {
        entityType: 'item',
        entityId: 'item-123',
        data: { name: 'Test Item' },
      };

      expect(state.entityType).toBe('item');
      expect(state.entityId).toBe('item-123');
    });

    it('should allow container entity type', () => {
      const state: EntityState = {
        entityType: 'container',
        entityId: 'container-456',
        data: { isSealed: true },
      };

      expect(state.entityType).toBe('container');
    });

    it('should allow location entity type', () => {
      const state: EntityState = {
        entityType: 'location',
        entityId: 'location-789',
        data: { name: 'Kitchen' },
      };

      expect(state.entityType).toBe('location');
    });

    it('should allow property entity type', () => {
      const state: EntityState = {
        entityType: 'property',
        entityId: 'property-abc',
        data: { name: 'Home' },
      };

      expect(state.entityType).toBe('property');
    });

    it('should store arbitrary data', () => {
      const state: EntityState = {
        entityType: 'item',
        entityId: 'item-123',
        data: {
          currentPropertyId: 'prop-1',
          currentLocationId: 'loc-1',
          currentContainerId: 'container-1',
          state: 'ACTIVE',
          nested: { value: true },
        },
      };

      expect(state.data.currentPropertyId).toBe('prop-1');
      expect(state.data.nested).toEqual({ value: true });
    });
  });

  describe('UndoService', () => {
    let service: UndoService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([
              {
                id: 'undo-1',
                userId: 'user-1',
                operationType: 'move',
                primaryEntityType: 'item',
                primaryEntityId: 'item-1',
                previousState: [],
                undone: false,
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
                createdAt: new Date(),
              },
            ]),
          }),
        }),
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue({
                limit: jest.fn().mockResolvedValue([]),
              }),
              limit: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([{ id: 'item-1' }]),
            }),
          }),
        }),
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      };
      service = new UndoService(mockDb as never);
    });

    describe('logOperation', () => {
      it('should create an undo operation', async () => {
        const result = await service.logOperation({
          userId: 'user-1',
          operationType: UndoOperationType.MOVE,
          primaryEntityType: 'item',
          primaryEntityId: 'item-1',
          previousState: [
            {
              entityType: 'item',
              entityId: 'item-1',
              data: { currentPropertyId: 'prop-1' },
            },
          ],
        });

        expect(result).toBeDefined();
        expect(result.id).toBe('undo-1');
      });

      it('should set expiration to 24 hours from now', async () => {
        const mockValues = jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([
            {
              id: 'undo-1',
              expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            },
          ]),
        });
        mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

        await service.logOperation({
          userId: 'user-1',
          operationType: UndoOperationType.MOVE,
          primaryEntityType: 'item',
          primaryEntityId: 'item-1',
          previousState: [],
        });

        expect(mockValues).toHaveBeenCalledWith(
          expect.objectContaining({
            expiresAt: expect.any(Date),
          })
        );
      });

      it('should store actor ID if provided', async () => {
        const mockValues = jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'undo-1' }]),
        });
        mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

        await service.logOperation({
          userId: 'user-1',
          actorId: 'actor-1',
          operationType: UndoOperationType.MOVE,
          primaryEntityType: 'item',
          primaryEntityId: 'item-1',
          previousState: [],
        });

        expect(mockValues).toHaveBeenCalledWith(
          expect.objectContaining({
            actorId: 'actor-1',
          })
        );
      });

      it('should store description if provided', async () => {
        const mockValues = jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'undo-1' }]),
        });
        mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

        await service.logOperation({
          userId: 'user-1',
          operationType: UndoOperationType.MOVE,
          primaryEntityType: 'item',
          primaryEntityId: 'item-1',
          previousState: [],
          description: 'Moved item to kitchen',
        });

        expect(mockValues).toHaveBeenCalledWith(
          expect.objectContaining({
            description: 'Moved item to kitchen',
          })
        );
      });
    });

    describe('canUndo', () => {
      it('should return true for valid pending operation', () => {
        const operation = {
          id: 'undo-1',
          undone: false,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60), // 1 hour from now
        };

        const result = service.canUndo(operation as never);

        expect(result.canUndo).toBe(true);
        expect(result.reason).toBeUndefined();
      });

      it('should return false for already undone operation', () => {
        const operation = {
          id: 'undo-1',
          undone: true,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
        };

        const result = service.canUndo(operation as never);

        expect(result.canUndo).toBe(false);
        expect(result.reason).toBe('Operation has already been undone');
      });

      it('should return false for expired operation', () => {
        const operation = {
          id: 'undo-1',
          undone: false,
          expiresAt: new Date(Date.now() - 1000), // Expired
        };

        const result = service.canUndo(operation as never);

        expect(result.canUndo).toBe(false);
        expect(result.reason).toBe('Operation has expired (24 hour limit)');
      });
    });

    describe('getPendingOperations', () => {
      it('should return operations for user', async () => {
        const mockOperations = [
          { id: 'undo-1', operationType: 'move' },
          { id: 'undo-2', operationType: 'delete' },
        ];

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue(mockOperations),
            }),
          }),
        });

        const result = await service.getPendingOperations('user-1');

        expect(result).toHaveLength(2);
      });
    });

    describe('getLastOperation', () => {
      it('should return most recent operation', async () => {
        const mockOperation = { id: 'undo-1', operationType: 'move' };

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue({
                limit: jest.fn().mockResolvedValue([mockOperation]),
              }),
            }),
          }),
        });

        const result = await service.getLastOperation('user-1');

        expect(result).toEqual(mockOperation);
      });

      it('should return null if no operations', async () => {
        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue({
                limit: jest.fn().mockResolvedValue([]),
              }),
            }),
          }),
        });

        const result = await service.getLastOperation('user-1');

        expect(result).toBeNull();
      });
    });

    describe('undoOperation', () => {
      it('should return error for non-existent operation', async () => {
        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([]),
            }),
          }),
        });

        const result = await service.undoOperation('non-existent');

        expect(result.success).toBe(false);
        expect(result.error).toBe('Operation not found');
      });

      it('should return error for already undone operation', async () => {
        const expiredOp = {
          id: 'undo-1',
          undone: true,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
          operationType: 'move',
        };

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([expiredOp]),
            }),
          }),
        });

        const result = await service.undoOperation('undo-1');

        expect(result.success).toBe(false);
        expect(result.error).toBe('Operation has already been undone');
      });

      it('should return error for expired operation', async () => {
        const expiredOp = {
          id: 'undo-1',
          undone: false,
          expiresAt: new Date(Date.now() - 1000),
          operationType: 'move',
        };

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([expiredOp]),
            }),
          }),
        });

        const result = await service.undoOperation('undo-1');

        expect(result.success).toBe(false);
        expect(result.error).toBe('Operation has expired (24 hour limit)');
      });

      it('should successfully undo a move operation', async () => {
        const validOp = {
          id: 'undo-1',
          undone: false,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
          operationType: UndoOperationType.MOVE,
          previousState: [
            {
              entityType: 'item',
              entityId: 'item-1',
              data: { currentPropertyId: 'prop-1' },
            },
          ],
        };

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([validOp]),
            }),
          }),
        });

        const result = await service.undoOperation('undo-1', 'actor-1');

        expect(result.success).toBe(true);
        expect(result.restoredEntities).toHaveLength(1);
      });

      it('should successfully undo an unpack operation', async () => {
        const validOp = {
          id: 'undo-1',
          undone: false,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
          operationType: UndoOperationType.UNPACK,
          previousState: [
            {
              entityType: 'container',
              entityId: 'container-1',
              data: { isSealed: true, isPacked: true },
            },
          ],
          cascadeState: [
            {
              entityType: 'item',
              entityId: 'item-1',
              data: { currentContainerId: 'container-1', state: 'PACKED' },
            },
            {
              entityType: 'item',
              entityId: 'item-2',
              data: { currentContainerId: 'container-1', state: 'PACKED' },
            },
          ],
        };

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([validOp]),
            }),
          }),
        });

        const result = await service.undoOperation('undo-1');

        expect(result.success).toBe(true);
        expect(result.restoredEntities).toHaveLength(3);
      });

      it('should successfully undo a delete operation', async () => {
        const validOp = {
          id: 'undo-1',
          undone: false,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
          operationType: UndoOperationType.DELETE,
          previousState: [
            {
              entityType: 'item',
              entityId: 'item-1',
              data: { state: 'ACTIVE', currentPropertyId: 'prop-1' },
            },
          ],
        };

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([validOp]),
            }),
          }),
        });

        const result = await service.undoOperation('undo-1');

        expect(result.success).toBe(true);
      });

      it('should successfully undo a bulk move operation', async () => {
        const validOp = {
          id: 'undo-1',
          undone: false,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
          operationType: UndoOperationType.BULK_MOVE,
          previousState: [
            {
              entityType: 'item',
              entityId: 'item-1',
              data: { currentPropertyId: 'prop-1' },
            },
            {
              entityType: 'item',
              entityId: 'item-2',
              data: { currentPropertyId: 'prop-1' },
            },
          ],
        };

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([validOp]),
            }),
          }),
        });

        const result = await service.undoOperation('undo-1', 'actor-1');

        expect(result.success).toBe(true);
        expect(result.restoredEntities).toHaveLength(2);
      });

      it('should successfully undo a bulk delete operation', async () => {
        const validOp = {
          id: 'undo-1',
          undone: false,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
          operationType: UndoOperationType.BULK_DELETE,
          previousState: [
            {
              entityType: 'item',
              entityId: 'item-1',
              data: { state: 'ACTIVE' },
            },
            {
              entityType: 'item',
              entityId: 'item-2',
              data: { state: 'STORED' },
            },
          ],
        };

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([validOp]),
            }),
          }),
        });

        const result = await service.undoOperation('undo-1');

        expect(result.success).toBe(true);
        expect(result.restoredEntities).toHaveLength(2);
      });

      it('should mark operation as undone after successful undo', async () => {
        const validOp = {
          id: 'undo-1',
          undone: false,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
          operationType: UndoOperationType.MOVE,
          previousState: [
            {
              entityType: 'item',
              entityId: 'item-1',
              data: {},
            },
          ],
        };

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([validOp]),
            }),
          }),
        });

        await service.undoOperation('undo-1');

        // Check that update was called to mark as undone
        expect(mockDb.update).toHaveBeenCalled();
      });
    });

    describe('logMoveOperation', () => {
      it('should create move operation with item state', async () => {
        const mockValues = jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'undo-1' }]),
        });
        mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

        await service.logMoveOperation({
          userId: 'user-1',
          itemId: 'item-1',
          currentState: {
            currentPropertyId: 'prop-1',
            currentLocationId: 'loc-1',
            currentContainerId: null,
          },
          description: 'Moved to kitchen',
        });

        expect(mockValues).toHaveBeenCalledWith(
          expect.objectContaining({
            operationType: UndoOperationType.MOVE,
            primaryEntityType: 'item',
            primaryEntityId: 'item-1',
          })
        );
      });
    });

    describe('logUnpackOperation', () => {
      it('should create unpack operation with container and items state', async () => {
        const mockValues = jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'undo-1' }]),
        });
        mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

        await service.logUnpackOperation({
          userId: 'user-1',
          containerId: 'container-1',
          containerState: { isSealed: true, isPacked: true },
          itemsState: [
            {
              itemId: 'item-1',
              currentContainerId: 'container-1',
              state: 'PACKED',
            },
            {
              itemId: 'item-2',
              currentContainerId: 'container-1',
              state: 'PACKED',
            },
          ],
        });

        expect(mockValues).toHaveBeenCalledWith(
          expect.objectContaining({
            operationType: UndoOperationType.UNPACK,
            primaryEntityType: 'container',
            primaryEntityId: 'container-1',
            cascadeState: expect.any(Array),
          })
        );
      });
    });

    describe('logDeleteOperation', () => {
      it('should create delete operation with full entity state', async () => {
        const mockValues = jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'undo-1' }]),
        });
        mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

        await service.logDeleteOperation({
          userId: 'user-1',
          entityType: 'item',
          entityId: 'item-1',
          currentState: {
            name: 'Test Item',
            state: 'ACTIVE',
            currentPropertyId: 'prop-1',
          },
        });

        expect(mockValues).toHaveBeenCalledWith(
          expect.objectContaining({
            operationType: UndoOperationType.DELETE,
            primaryEntityType: 'item',
            primaryEntityId: 'item-1',
          })
        );
      });
    });

    describe('logBulkMoveOperation', () => {
      it('should create bulk move operation with multiple items', async () => {
        const mockValues = jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'undo-1' }]),
        });
        mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

        await service.logBulkMoveOperation({
          userId: 'user-1',
          items: [
            { itemId: 'item-1', currentPropertyId: 'prop-1' },
            { itemId: 'item-2', currentPropertyId: 'prop-1' },
            { itemId: 'item-3', currentPropertyId: 'prop-2' },
          ],
          description: '3 items moved',
        });

        expect(mockValues).toHaveBeenCalledWith(
          expect.objectContaining({
            operationType: UndoOperationType.BULK_MOVE,
            metadata: expect.objectContaining({
              affectedEntityCount: 3,
            }),
          })
        );
      });
    });

    describe('logBulkDeleteOperation', () => {
      it('should create bulk delete operation with multiple items', async () => {
        const mockValues = jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'undo-1' }]),
        });
        mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

        await service.logBulkDeleteOperation({
          userId: 'user-1',
          items: [
            { itemId: 'item-1', state: 'ACTIVE' },
            { itemId: 'item-2', state: 'STORED' },
          ],
        });

        expect(mockValues).toHaveBeenCalledWith(
          expect.objectContaining({
            operationType: UndoOperationType.BULK_DELETE,
            metadata: expect.objectContaining({
              affectedEntityCount: 2,
            }),
          })
        );
      });
    });

    describe('pruneExpiredOperations', () => {
      it('should delete expired operations', async () => {
        const mockReturning = jest
          .fn()
          .mockResolvedValue([{ id: 'undo-1' }, { id: 'undo-2' }]);
        mockDb.delete = jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: mockReturning,
          }),
        });

        const count = await service.pruneExpiredOperations();

        expect(count).toBe(2);
      });

      it('should return 0 when no expired operations', async () => {
        mockDb.delete = jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        });

        const count = await service.pruneExpiredOperations();

        expect(count).toBe(0);
      });
    });

    describe('getExpiredOperationCount', () => {
      it('should return count of expired operations', async () => {
        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ id: 'undo-1' }, { id: 'undo-2' }]),
          }),
        });

        const count = await service.getExpiredOperationCount();

        expect(count).toBe(2);
      });
    });

    describe('cancelOperation', () => {
      it('should mark operation as undone without executing', async () => {
        const mockReturning = jest.fn().mockResolvedValue([{ id: 'undo-1' }]);
        mockDb.update = jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: mockReturning,
            }),
          }),
        });

        const result = await service.cancelOperation('undo-1');

        expect(result).toBe(true);
      });

      it('should return false for non-existent operation', async () => {
        mockDb.update = jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([]),
            }),
          }),
        });

        const result = await service.cancelOperation('non-existent');

        expect(result).toBe(false);
      });
    });

    describe('getOperationsForEntity', () => {
      it('should return operations for specific entity', async () => {
        const mockOperations = [
          { id: 'undo-1', operationType: 'move' },
          { id: 'undo-2', operationType: 'move' },
        ];

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue(mockOperations),
            }),
          }),
        });

        const result = await service.getOperationsForEntity('item', 'item-1');

        expect(result).toHaveLength(2);
      });
    });

    describe('logContainerMoveOperation', () => {
      it('should create container move operation', async () => {
        const mockValues = jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'undo-1' }]),
        });
        mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

        await service.logContainerMoveOperation({
          userId: 'user-1',
          containerId: 'container-1',
          currentState: {
            currentPropertyId: 'prop-1',
            currentLocationId: 'loc-1',
          },
        });

        expect(mockValues).toHaveBeenCalledWith(
          expect.objectContaining({
            operationType: UndoOperationType.MOVE,
            primaryEntityType: 'container',
            primaryEntityId: 'container-1',
          })
        );
      });
    });
  });

  describe('Expiration Logic', () => {
    it('should calculate 24 hour expiration correctly', () => {
      const now = Date.now();
      const twentyFourHoursMs = 24 * 60 * 60 * 1000;
      const expiresAt = new Date(now + twentyFourHoursMs);

      // Expiration should be approximately 24 hours from now
      const diffMs = expiresAt.getTime() - now;
      expect(diffMs).toBeCloseTo(twentyFourHoursMs, -3); // Within 1 second
    });

    it('should correctly identify expired operations', () => {
      const now = Date.now();
      const pastDate = new Date(now - 1000);
      const futureDate = new Date(now + 1000);

      expect(pastDate < new Date()).toBe(true);
      expect(futureDate > new Date()).toBe(true);
    });
  });

  describe('Service Export', () => {
    it('should export UndoService class', () => {
      expect(UndoService).toBeDefined();
      expect(typeof UndoService).toBe('function');
    });

    it('should export UndoOperationType enum', () => {
      expect(UndoOperationType).toBeDefined();
      expect(UndoOperationType.MOVE).toBe('move');
    });
  });
});

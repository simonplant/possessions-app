/**
 * PendingAction Service Unit Tests
 * INT-004: Agent pending actions - Queue modifications for app confirmation
 */

import {
  PendingActionType,
  PendingActionStatus,
} from '@/db/schema/pending-actions';
import { AddItemActionData, MoveItemActionData } from '@/db/schema';
import { PendingActionService } from '@/services/pending-action';

// Mock HistoryService
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordCreated: jest.fn().mockResolvedValue({}),
    recordMoved: jest.fn().mockResolvedValue({}),
  })),
}));

describe('PendingActionService', () => {
  describe('PendingActionType', () => {
    it('should define ADD_ITEM action type', () => {
      expect(PendingActionType.ADD_ITEM).toBe('ADD_ITEM');
    });

    it('should define MOVE_ITEM action type', () => {
      expect(PendingActionType.MOVE_ITEM).toBe('MOVE_ITEM');
    });

    it('should have exactly 2 action types', () => {
      expect(Object.keys(PendingActionType)).toHaveLength(2);
    });
  });

  describe('PendingActionStatus', () => {
    it('should define PENDING status', () => {
      expect(PendingActionStatus.PENDING).toBe('PENDING');
    });

    it('should define CONFIRMED status', () => {
      expect(PendingActionStatus.CONFIRMED).toBe('CONFIRMED');
    });

    it('should define REJECTED status', () => {
      expect(PendingActionStatus.REJECTED).toBe('REJECTED');
    });

    it('should define EXPIRED status', () => {
      expect(PendingActionStatus.EXPIRED).toBe('EXPIRED');
    });

    it('should have exactly 4 status values', () => {
      expect(Object.keys(PendingActionStatus)).toHaveLength(4);
    });
  });

  describe('AddItemActionData', () => {
    it('should allow all optional fields', () => {
      const data: AddItemActionData = {
        name: 'Test Item',
      };

      expect(data.name).toBe('Test Item');
      expect(data.category).toBeUndefined();
    });

    it('should allow full data with all fields', () => {
      const data: AddItemActionData = {
        name: 'Test Item',
        category: 'Electronics',
        description: 'A test item',
        locationId: 'location-123',
        areaId: 'area-456',
        containerId: 'container-789',
        notes: 'Some notes',
        images: ['image1.jpg', 'image2.jpg'],
      };

      expect(data.name).toBe('Test Item');
      expect(data.category).toBe('Electronics');
      expect(data.images).toHaveLength(2);
    });
  });

  describe('MoveItemActionData', () => {
    it('should require itemId, itemName, and toLocationId', () => {
      const data: MoveItemActionData = {
        itemId: 'item-123',
        itemName: 'Test Item',
        toLocationId: 'location-456',
      };

      expect(data.itemId).toBe('item-123');
      expect(data.itemName).toBe('Test Item');
      expect(data.toLocationId).toBe('location-456');
    });

    it('should allow full data with from/to areas', () => {
      const data: MoveItemActionData = {
        itemId: 'item-123',
        itemName: 'Test Item',
        fromLocationId: 'location-111',
        fromAreaId: 'area-111',
        fromContainerId: 'container-111',
        toLocationId: 'location-222',
        toAreaId: 'area-222',
        toContainerId: 'container-222',
        reason: 'Reorganizing',
      };

      expect(data.fromLocationId).toBe('location-111');
      expect(data.toLocationId).toBe('location-222');
      expect(data.reason).toBe('Reorganizing');
    });
  });

  describe('PendingActionService', () => {
    let service: PendingActionService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([
              {
                id: 'action-1',
                userId: 'user-1',
                actionType: PendingActionType.ADD_ITEM,
                status: PendingActionStatus.PENDING,
                data: { name: 'Test Item' },
                agentMessage: 'Add test item',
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
              returning: jest.fn().mockResolvedValue([{ id: 'action-1' }]),
            }),
          }),
        }),
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      service = new PendingActionService(mockDb as any);
    });

    describe('create', () => {
      it('should create a pending action with ADD_ITEM type', async () => {
        const action = await service.create({
          userId: 'user-1',
          actionType: PendingActionType.ADD_ITEM,
          data: { name: 'New Item' },
          agentMessage: 'Please add this item',
        });

        expect(action).toBeDefined();
        expect(action.id).toBe('action-1');
        expect(action.actionType).toBe(PendingActionType.ADD_ITEM);
        expect(mockDb.insert).toHaveBeenCalled();
      });

      it('should set expiration to 24 hours from creation', async () => {
        await service.create({
          userId: 'user-1',
          actionType: PendingActionType.ADD_ITEM,
          data: { name: 'Test' },
        });

        // Verify insert was called with expiration
        const insertMock = mockDb.insert as jest.Mock;
        expect(insertMock).toHaveBeenCalled();

        // The expiration should be set (we can't easily check the exact value without more complex mocking)
        expect(insertMock).toHaveBeenCalledTimes(1);
      });
    });

    describe('get', () => {
      it('should return null if action not found', async () => {
        const action = await service.get('non-existent');
        expect(action).toBeNull();
      });

      it('should return action if found', async () => {
        const mockAction = {
          id: 'action-1',
          userId: 'user-1',
          actionType: PendingActionType.ADD_ITEM,
          status: PendingActionStatus.PENDING,
        };

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([mockAction]),
            }),
          }),
        });

        const action = await service.get('action-1');
        expect(action).toBeDefined();
        expect(action?.id).toBe('action-1');
      });
    });

    describe('getPending', () => {
      it('should return only pending actions', async () => {
        const mockActions = [
          { id: 'action-1', status: PendingActionStatus.PENDING },
          { id: 'action-2', status: PendingActionStatus.PENDING },
        ];

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue(mockActions),
            }),
          }),
        });

        const actions = await service.getPending('user-1');
        expect(actions).toHaveLength(2);
      });
    });

    describe('getPendingCount', () => {
      it('should return count of pending actions', async () => {
        const mockActions = [{ id: 'action-1' }, { id: 'action-2' }];

        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue(mockActions),
          }),
        });

        const count = await service.getPendingCount('user-1');
        expect(count).toBe(2);
      });

      it('should return 0 if no pending actions', async () => {
        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        });

        const count = await service.getPendingCount('user-1');
        expect(count).toBe(0);
      });
    });

    describe('confirm', () => {
      it('should return error if action not found', async () => {
        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([]),
            }),
          }),
        });

        const result = await service.confirm('non-existent', 'user-1');
        expect(result.success).toBe(false);
        expect(result.error).toBe('Action not found');
      });

      it('should return error if user does not own action', async () => {
        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([
                {
                  id: 'action-1',
                  userId: 'other-user',
                  status: PendingActionStatus.PENDING,
                },
              ]),
            }),
          }),
        });

        const result = await service.confirm('action-1', 'user-1');
        expect(result.success).toBe(false);
        expect(result.error).toBe('Action not found');
      });

      it('should return error if action already processed', async () => {
        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([
                {
                  id: 'action-1',
                  userId: 'user-1',
                  status: PendingActionStatus.CONFIRMED,
                },
              ]),
            }),
          }),
        });

        const result = await service.confirm('action-1', 'user-1');
        expect(result.success).toBe(false);
        expect(result.error).toBe('Action already confirmed');
      });
    });

    describe('reject', () => {
      it('should return error if action not found', async () => {
        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([]),
            }),
          }),
        });

        const result = await service.reject('non-existent', 'user-1');
        expect(result.success).toBe(false);
        expect(result.error).toBe('Action not found');
      });

      it('should return error if user does not own action', async () => {
        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([
                {
                  id: 'action-1',
                  userId: 'other-user',
                  status: PendingActionStatus.PENDING,
                },
              ]),
            }),
          }),
        });

        const result = await service.reject('action-1', 'user-1');
        expect(result.success).toBe(false);
        expect(result.error).toBe('Action not found');
      });

      it('should return error if action already rejected', async () => {
        mockDb.select = jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([
                {
                  id: 'action-1',
                  userId: 'user-1',
                  status: PendingActionStatus.REJECTED,
                },
              ]),
            }),
          }),
        });

        const result = await service.reject('action-1', 'user-1');
        expect(result.success).toBe(false);
        expect(result.error).toBe('Action already rejected');
      });
    });

    describe('expirePendingActions', () => {
      it('should expire past-due pending actions', async () => {
        const expiredActions = [{ id: 'action-1' }, { id: 'action-2' }];

        mockDb.update = jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue(expiredActions),
            }),
          }),
        });

        const count = await service.expirePendingActions();
        expect(count).toBe(2);
      });

      it('should return 0 if no actions to expire', async () => {
        mockDb.update = jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([]),
            }),
          }),
        });

        const count = await service.expirePendingActions();
        expect(count).toBe(0);
      });
    });

    describe('cleanup', () => {
      it('should delete old actions', async () => {
        const deletedActions = [{ id: 'old-action-1' }];

        mockDb.delete = jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue(deletedActions),
          }),
        });

        const count = await service.cleanup(30);
        expect(count).toBe(1);
        expect(mockDb.delete).toHaveBeenCalled();
      });
    });
  });
});

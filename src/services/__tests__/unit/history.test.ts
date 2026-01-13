/**
 * HistoryService unit tests
 * DATA-006: Item history timeline - Visual audit trail
 */

import { HistoryService } from '@/services/history';

// Mock the database
const mockDb = {
  insert: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: jest.fn(),
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  offset: jest.fn().mockReturnThis(),
};

describe('HistoryService', () => {
  let service: HistoryService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new HistoryService(mockDb as never);
  });

  describe('recordEvent', () => {
    it('creates a new history event', async () => {
      const mockEvent = {
        id: 'event-1',
        itemId: 'item-1',
        eventType: 'created',
        actorId: 'user-1',
        actorType: 'user',
        createdAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([mockEvent]);

      const result = await service.recordEvent({
        itemId: 'item-1',
        eventType: 'created',
        actorId: 'user-1',
      });

      expect(result).toEqual(mockEvent);
      expect(mockDb.insert).toHaveBeenCalled();
      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: 'item-1',
          eventType: 'created',
          actorId: 'user-1',
        })
      );
    });

    it('defaults actorType to user', async () => {
      const mockEvent = { id: 'event-1', actorType: 'user' };
      mockDb.returning.mockResolvedValue([mockEvent]);

      await service.recordEvent({
        itemId: 'item-1',
        eventType: 'created',
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: 'user',
        })
      );
    });

    it('includes state transitions when provided', async () => {
      const mockEvent = { id: 'event-1' };
      mockDb.returning.mockResolvedValue([mockEvent]);

      await service.recordEvent({
        itemId: 'item-1',
        eventType: 'state_changed',
        previousState: 'ACTIVE',
        newState: 'LOANED',
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          previousState: 'ACTIVE',
          newState: 'LOANED',
        })
      );
    });

    it('includes location transitions when provided', async () => {
      const mockEvent = { id: 'event-1' };
      mockDb.returning.mockResolvedValue([mockEvent]);

      await service.recordEvent({
        itemId: 'item-1',
        eventType: 'moved',
        fromBuildingId: 'building-1',
        fromLocationId: 'loc-1',
        toBuildingId: 'building-2',
        toLocationId: 'loc-2',
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          fromBuildingId: 'building-1',
          fromLocationId: 'loc-1',
          toBuildingId: 'building-2',
          toLocationId: 'loc-2',
        })
      );
    });

    it('includes evidence photo URL', async () => {
      const mockEvent = { id: 'event-1' };
      mockDb.returning.mockResolvedValue([mockEvent]);

      await service.recordEvent({
        itemId: 'item-1',
        eventType: 'verified',
        evidencePhotoUrl: 'https://example.com/photo.jpg',
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          evidencePhotoUrl: 'https://example.com/photo.jpg',
        })
      );
    });
  });

  describe('getItemHistory', () => {
    it('returns all events for an item in reverse chronological order', async () => {
      const mockEvents = [
        { id: 'event-2', eventType: 'moved', createdAt: new Date('2024-01-02') },
        { id: 'event-1', eventType: 'created', createdAt: new Date('2024-01-01') },
      ];

      mockDb.orderBy.mockResolvedValue(mockEvents);

      const result = await service.getItemHistory('item-1');

      expect(result).toEqual(mockEvents);
      expect(mockDb.select).toHaveBeenCalled();
      expect(mockDb.from).toHaveBeenCalled();
      expect(mockDb.where).toHaveBeenCalled();
      expect(mockDb.orderBy).toHaveBeenCalled();
    });
  });

  describe('getItemHistoryPaginated', () => {
    it('returns paginated events with metadata', async () => {
      const mockEvents = [
        { id: 'event-2', eventType: 'moved' },
        { id: 'event-1', eventType: 'created' },
      ];

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockReturnThis();

      // First call returns count
      mockDb.where.mockResolvedValueOnce([{ count: 5 }]);

      // Second call returns events (through offset)
      mockDb.orderBy.mockReturnThis();
      mockDb.limit.mockReturnThis();
      mockDb.offset.mockResolvedValueOnce(mockEvents);

      const result = await service.getItemHistoryPaginated('item-1', {
        limit: 2,
        offset: 0,
      });

      expect(result.events).toEqual(mockEvents);
      expect(result.total).toBe(5);
      expect(result.limit).toBe(2);
      expect(result.offset).toBe(0);
      expect(result.hasMore).toBe(true);
    });

    it('uses default limit of 20 and offset of 0', async () => {
      mockDb.where.mockResolvedValueOnce([{ count: 5 }]);
      mockDb.offset.mockResolvedValueOnce([]);

      const result = await service.getItemHistoryPaginated('item-1');

      expect(result.limit).toBe(20);
      expect(result.offset).toBe(0);
      expect(mockDb.limit).toHaveBeenCalledWith(20);
      expect(mockDb.offset).toHaveBeenCalledWith(0);
    });

    it('returns hasMore=false when no more events', async () => {
      const mockEvents = [{ id: 'event-1' }, { id: 'event-2' }];

      mockDb.where.mockResolvedValueOnce([{ count: 2 }]);
      mockDb.offset.mockResolvedValueOnce(mockEvents);

      const result = await service.getItemHistoryPaginated('item-1', {
        limit: 10,
        offset: 0,
      });

      expect(result.hasMore).toBe(false);
    });

    it('filters by event types when provided', async () => {
      mockDb.where.mockResolvedValueOnce([{ count: 3 }]);
      mockDb.offset.mockResolvedValueOnce([]);

      await service.getItemHistoryPaginated('item-1', {
        eventTypes: ['moved', 'created'],
      });

      // Verify where was called (filtering applied)
      expect(mockDb.where).toHaveBeenCalled();
    });

    it('handles single event type filter', async () => {
      mockDb.where.mockResolvedValueOnce([{ count: 1 }]);
      mockDb.offset.mockResolvedValueOnce([]);

      await service.getItemHistoryPaginated('item-1', {
        eventTypes: ['moved'],
      });

      expect(mockDb.where).toHaveBeenCalled();
    });
  });

  describe('getLastEvent', () => {
    it('returns the most recent event', async () => {
      const mockEvent = { id: 'event-1', eventType: 'moved' };

      mockDb.limit.mockResolvedValue([mockEvent]);

      const result = await service.getLastEvent('item-1');

      expect(result).toEqual(mockEvent);
      expect(mockDb.limit).toHaveBeenCalledWith(1);
    });

    it('returns null when no events exist', async () => {
      mockDb.limit.mockResolvedValue([]);

      const result = await service.getLastEvent('item-1');

      expect(result).toBeNull();
    });
  });

  describe('getEventsByType', () => {
    it('returns events of specific type', async () => {
      const mockEvents = [
        { id: 'event-1', eventType: 'moved' },
        { id: 'event-2', eventType: 'moved' },
      ];

      mockDb.orderBy.mockResolvedValue(mockEvents);

      const result = await service.getEventsByType('item-1', 'moved');

      expect(result).toEqual(mockEvents);
      expect(mockDb.where).toHaveBeenCalled();
    });
  });

  describe('helper methods', () => {
    beforeEach(() => {
      mockDb.returning.mockResolvedValue([{ id: 'event-1' }]);
    });

    describe('recordCreated', () => {
      it('creates event with correct type', async () => {
        await service.recordCreated({
          itemId: 'item-1',
          actorId: 'user-1',
          buildingId: 'building-1',
          locationId: 'loc-1',
          state: 'ACTIVE',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'created',
            newState: 'ACTIVE',
            toBuildingId: 'building-1',
            toLocationId: 'loc-1',
          })
        );
      });
    });

    describe('recordMoved', () => {
      it('creates event with from/to locations', async () => {
        await service.recordMoved({
          itemId: 'item-1',
          actorId: 'user-1',
          fromBuildingId: 'building-1',
          fromLocationId: 'loc-1',
          toBuildingId: 'building-2',
          toLocationId: 'loc-2',
          notes: 'Moving to new room',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'moved',
            fromBuildingId: 'building-1',
            fromLocationId: 'loc-1',
            toBuildingId: 'building-2',
            toLocationId: 'loc-2',
            notes: 'Moving to new room',
          })
        );
      });
    });

    describe('recordStateChanged', () => {
      it('creates event with previous and new state', async () => {
        await service.recordStateChanged({
          itemId: 'item-1',
          actorId: 'user-1',
          previousState: 'ACTIVE',
          newState: 'LOANED',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'state_changed',
            previousState: 'ACTIVE',
            newState: 'LOANED',
          })
        );
      });
    });

    describe('recordPacked', () => {
      it('creates event with container and PACKED state', async () => {
        await service.recordPacked({
          itemId: 'item-1',
          actorId: 'user-1',
          containerId: 'container-1',
          previousState: 'ACTIVE',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'packed',
            newState: 'PACKED',
            toContainerId: 'container-1',
          })
        );
      });
    });

    describe('recordUnpacked', () => {
      it('creates event with ACTIVE state', async () => {
        await service.recordUnpacked({
          itemId: 'item-1',
          actorId: 'user-1',
          containerId: 'container-1',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'unpacked',
            previousState: 'PACKED',
            newState: 'ACTIVE',
            fromContainerId: 'container-1',
          })
        );
      });
    });

    describe('recordLoaned', () => {
      it('creates event with loanedTo in metadata', async () => {
        await service.recordLoaned({
          itemId: 'item-1',
          actorId: 'user-1',
          previousState: 'ACTIVE',
          loanedTo: 'John Doe',
          expectedReturnDate: '2024-12-31',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'loaned',
            newState: 'LOANED',
            metadata: {
              loanedTo: 'John Doe',
              expectedReturnDate: '2024-12-31',
            },
          })
        );
      });
    });

    describe('recordReturned', () => {
      it('creates event with ACTIVE state', async () => {
        await service.recordReturned({
          itemId: 'item-1',
          actorId: 'user-1',
          buildingId: 'building-1',
          locationId: 'loc-1',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'returned',
            previousState: 'LOANED',
            newState: 'ACTIVE',
          })
        );
      });
    });

    describe('recordListed', () => {
      it('creates event with listing metadata', async () => {
        await service.recordListed({
          itemId: 'item-1',
          actorId: 'user-1',
          previousState: 'ACTIVE',
          platform: 'eBay',
          price: 99.99,
          listingUrl: 'https://ebay.com/item/123',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'listed',
            newState: 'LISTED',
            metadata: {
              platform: 'eBay',
              askingPrice: 99.99,
              listingUrl: 'https://ebay.com/item/123',
            },
          })
        );
      });
    });

    describe('recordSold', () => {
      it('creates event with sale metadata', async () => {
        await service.recordSold({
          itemId: 'item-1',
          actorId: 'user-1',
          soldPrice: 85.0,
          platform: 'eBay',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'sold',
            previousState: 'LISTED',
            newState: 'SOLD',
            metadata: {
              soldPrice: 85.0,
              platform: 'eBay',
            },
          })
        );
      });
    });

    describe('recordUnlisted', () => {
      it('creates event with ACTIVE state', async () => {
        await service.recordUnlisted({
          itemId: 'item-1',
          actorId: 'user-1',
          notes: 'Changed my mind',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'unlisted',
            previousState: 'LISTED',
            newState: 'ACTIVE',
          })
        );
      });
    });

    describe('recordDonated', () => {
      it('creates event with recipient in metadata', async () => {
        await service.recordDonated({
          itemId: 'item-1',
          actorId: 'user-1',
          previousState: 'ACTIVE',
          recipient: 'Goodwill',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'donated',
            newState: 'DONATED',
            metadata: { recipient: 'Goodwill' },
          })
        );
      });
    });

    describe('recordDisposed', () => {
      it('creates event with reason in metadata', async () => {
        await service.recordDisposed({
          itemId: 'item-1',
          actorId: 'user-1',
          previousState: 'ACTIVE',
          reason: 'Broken beyond repair',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'disposed',
            newState: 'DISPOSED',
            metadata: { reason: 'Broken beyond repair' },
          })
        );
      });
    });

    describe('recordVerified', () => {
      it('creates event with verification status', async () => {
        await service.recordVerified({
          itemId: 'item-1',
          actorId: 'user-1',
          status: 'confirmed',
          buildingId: 'building-1',
          locationId: 'loc-1',
          evidencePhotoUrl: 'https://example.com/photo.jpg',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'verified',
            metadata: { verificationStatus: 'confirmed' },
            evidencePhotoUrl: 'https://example.com/photo.jpg',
          })
        );
      });

      it('uses empty metadata when status not provided', async () => {
        await service.recordVerified({
          itemId: 'item-1',
          actorId: 'user-1',
          buildingId: 'building-1',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'verified',
            metadata: {},
          })
        );
      });
    });

    describe('recordDonated', () => {
      it('uses empty metadata when recipient not provided', async () => {
        await service.recordDonated({
          itemId: 'item-1',
          actorId: 'user-1',
          previousState: 'ACTIVE',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'donated',
            newState: 'DONATED',
            metadata: {},
          })
        );
      });
    });

    describe('recordDisposed', () => {
      it('uses empty metadata when reason not provided', async () => {
        await service.recordDisposed({
          itemId: 'item-1',
          actorId: 'user-1',
          previousState: 'ACTIVE',
        });

        expect(mockDb.values).toHaveBeenCalledWith(
          expect.objectContaining({
            eventType: 'disposed',
            newState: 'DISPOSED',
            metadata: {},
          })
        );
      });
    });
  });

  describe('immutability verification', () => {
    it('service does not expose update methods', () => {
      expect((service as unknown as Record<string, unknown>)['updateEvent']).toBeUndefined();
      expect((service as unknown as Record<string, unknown>)['update']).toBeUndefined();
      expect((service as unknown as Record<string, unknown>)['modify']).toBeUndefined();
    });

    it('service does not expose delete methods', () => {
      expect((service as unknown as Record<string, unknown>)['deleteEvent']).toBeUndefined();
      expect((service as unknown as Record<string, unknown>)['delete']).toBeUndefined();
      expect((service as unknown as Record<string, unknown>)['remove']).toBeUndefined();
    });

    it('recordEvent only uses insert operation', async () => {
      mockDb.returning.mockResolvedValue([{ id: 'event-1' }]);

      await service.recordEvent({
        itemId: 'item-1',
        eventType: 'created',
        actorId: 'user-1',
      });

      expect(mockDb.insert).toHaveBeenCalled();
      // Verify mockDb has no update/delete methods (append-only pattern)
      expect('update' in mockDb).toBe(false);
      expect('delete' in mockDb).toBe(false);
    });
  });

  describe('history survives item changes', () => {
    it('maintains history when item location changes', async () => {
      const moveEvents = [
        { id: 'event-3', eventType: 'moved', toBuildingId: 'building-3', createdAt: new Date('2024-01-03') },
        { id: 'event-2', eventType: 'moved', toBuildingId: 'building-2', createdAt: new Date('2024-01-02') },
        { id: 'event-1', eventType: 'created', toBuildingId: 'building-1', createdAt: new Date('2024-01-01') },
      ];

      mockDb.orderBy.mockResolvedValue(moveEvents);

      const history = await service.getItemHistory('item-1');

      expect(history).toHaveLength(3);
      expect(history[0].eventType).toBe('moved');
      expect(history[2].eventType).toBe('created');
    });

    it('records complete from/to location for moves', async () => {
      mockDb.returning.mockResolvedValue([{ id: 'event-1' }]);

      await service.recordMoved({
        itemId: 'item-1',
        actorId: 'user-1',
        fromBuildingId: 'building-1',
        fromLocationId: 'loc-1',
        toBuildingId: 'building-2',
        toLocationId: 'loc-2',
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          fromBuildingId: 'building-1',
          fromLocationId: 'loc-1',
          toBuildingId: 'building-2',
          toLocationId: 'loc-2',
        })
      );
    });

    it('tracks container changes separately from location', async () => {
      mockDb.returning.mockResolvedValue([{ id: 'event-1' }]);

      await service.recordPacked({
        itemId: 'item-1',
        actorId: 'user-1',
        containerId: 'container-1',
        previousState: 'ACTIVE',
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          toContainerId: 'container-1',
          newState: 'PACKED',
        })
      );

      mockDb.returning.mockResolvedValue([{ id: 'event-2' }]);

      await service.recordUnpacked({
        itemId: 'item-1',
        actorId: 'user-1',
        containerId: 'container-1',
        toBuildingId: 'building-2',
        toLocationId: 'loc-2',
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          fromContainerId: 'container-1',
          toBuildingId: 'building-2',
          toLocationId: 'loc-2',
          newState: 'ACTIVE',
        })
      );
    });
  });

  describe('edge cases', () => {
    it('handles empty count result gracefully', async () => {
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValueOnce([{}]); // count is undefined
      mockDb.orderBy.mockReturnThis();
      mockDb.limit.mockReturnThis();
      mockDb.offset.mockResolvedValueOnce([]);

      const result = await service.getItemHistoryPaginated('item-1');

      expect(result.total).toBe(0);
      expect(result.hasMore).toBe(false);
    });

    it('handles null count result gracefully', async () => {
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValueOnce([{ count: null }]);
      mockDb.orderBy.mockReturnThis();
      mockDb.limit.mockReturnThis();
      mockDb.offset.mockResolvedValueOnce([]);

      const result = await service.getItemHistoryPaginated('item-1');

      expect(result.total).toBe(0);
    });
  });
});

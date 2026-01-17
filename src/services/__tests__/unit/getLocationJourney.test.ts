/**
 * HistoryService.getLocationJourney unit tests
 *
 * Tests for DATA-007: Location history - Where item has been
 */

import { HistoryService } from '@/services/history';

// Mock database
const mockDb = {
  query: {
    itemHistory: {
      findMany: jest.fn(),
    },
  },
};

describe('HistoryService.getLocationJourney', () => {
  let service: HistoryService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new HistoryService(mockDb as never);
  });

  describe('basic functionality', () => {
    it('returns empty array when no history events', async () => {
      mockDb.query.itemHistory.findMany.mockResolvedValue([]);

      const journey = await service.getLocationJourney('item-1');

      expect(journey).toEqual([]);
    });

    it('returns empty array when no location-relevant events', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'updated',
          toBuildingId: null,
          toLocationId: null,
          toContainerId: null,
          createdAt: new Date('2024-01-01'),
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      expect(journey).toEqual([]);
    });

    it('extracts location from created event', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'created',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Living Room' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-01T10:00:00Z'),
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      expect(journey).toHaveLength(1);
      expect(journey[0].buildingName).toBe('Home');
      expect(journey[0].locationName).toBe('Living Room');
      expect(journey[0].isCurrent).toBe(true);
      expect(journey[0].arrivalEventType).toBe('created');
    });
  });

  describe('location changes', () => {
    it('tracks multiple locations over time', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'created',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Living Room' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-01T10:00:00Z'),
        },
        {
          id: 'event-2',
          itemId: 'item-1',
          eventType: 'moved',
          toBuildingId: 'building-1',
          toLocationId: 'loc-2',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Bedroom' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-15T14:00:00Z'),
        },
        {
          id: 'event-3',
          itemId: 'item-1',
          eventType: 'moved',
          toBuildingId: 'building-2',
          toLocationId: 'loc-3',
          toContainerId: null,
          toBuilding: { name: 'Office' },
          toLocation: { name: 'Desk' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-02-01T09:00:00Z'),
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      expect(journey).toHaveLength(3);

      // First location
      expect(journey[0].buildingName).toBe('Home');
      expect(journey[0].locationName).toBe('Living Room');
      expect(journey[0].isCurrent).toBe(false);
      expect(journey[0].departedAt).toBe('2024-01-15T14:00:00.000Z');

      // Second location
      expect(journey[1].buildingName).toBe('Home');
      expect(journey[1].locationName).toBe('Bedroom');
      expect(journey[1].isCurrent).toBe(false);

      // Current location
      expect(journey[2].buildingName).toBe('Office');
      expect(journey[2].locationName).toBe('Desk');
      expect(journey[2].isCurrent).toBe(true);
      expect(journey[2].departedAt).toBeNull();
    });

    it('calculates duration at each location', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'created',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Living Room' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-01T00:00:00Z'),
        },
        {
          id: 'event-2',
          itemId: 'item-1',
          eventType: 'moved',
          toBuildingId: 'building-1',
          toLocationId: 'loc-2',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Bedroom' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-11T00:00:00Z'), // 10 days later
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      // 10 days in milliseconds
      expect(journey[0].durationMs).toBe(10 * 24 * 60 * 60 * 1000);
    });
  });

  describe('container handling', () => {
    it('tracks items in containers', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'created',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: 'container-1',
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Storage' },
          toContainer: { name: 'Box A' },
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-01T10:00:00Z'),
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      expect(journey).toHaveLength(1);
      expect(journey[0].containerName).toBe('Box A');
      expect(journey[0].containerId).toBe('container-1');
    });

    it('handles unpacked events', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'created',
          toBuildingId: 'building-1',
          toLocationId: null,
          toContainerId: 'container-1',
          toBuilding: { name: 'Home' },
          toLocation: null,
          toContainer: { name: 'Moving Box' },
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-01T10:00:00Z'),
        },
        {
          id: 'event-2',
          itemId: 'item-1',
          eventType: 'unpacked',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Kitchen' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-05T10:00:00Z'),
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      expect(journey).toHaveLength(2);
      expect(journey[0].containerName).toBe('Moving Box');
      expect(journey[0].arrivalEventType).toBe('created');
      expect(journey[1].locationName).toBe('Kitchen');
      expect(journey[1].arrivalEventType).toBe('unpacked');
    });
  });

  describe('verification tracking', () => {
    it('tracks verification events at same location', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'created',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Living Room' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-01T10:00:00Z'),
        },
        {
          id: 'event-2',
          itemId: 'item-1',
          eventType: 'verified',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Living Room' },
          toContainer: null,
          metadata: { verificationStatus: 'confirmed' },
          evidencePhotoUrl: 'https://example.com/photo.jpg',
          notes: 'Found in good condition',
          createdAt: new Date('2024-01-15T10:00:00Z'),
        },
        {
          id: 'event-3',
          itemId: 'item-1',
          eventType: 'verified',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Living Room' },
          toContainer: null,
          metadata: { verificationStatus: 'confirmed' },
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-02-01T10:00:00Z'),
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      expect(journey).toHaveLength(1);
      expect(journey[0].verifications).toHaveLength(2);
      expect(journey[0].verifications[0].status).toBe('confirmed');
      expect(journey[0].verifications[0].evidencePhotoUrl).toBe('https://example.com/photo.jpg');
      expect(journey[0].verifications[0].notes).toBe('Found in good condition');
    });

    it('does not count verification as location change if same location', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'created',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Living Room' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-01T10:00:00Z'),
        },
        {
          id: 'event-2',
          itemId: 'item-1',
          eventType: 'verified',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Living Room' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-15T10:00:00Z'),
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      // Should be 1 location with 1 verification, not 2 separate locations
      expect(journey).toHaveLength(1);
      expect(journey[0].verifications).toHaveLength(1);
    });
  });

  describe('returned events', () => {
    it('handles returned from loan events', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'created',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Living Room' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-01T10:00:00Z'),
        },
        {
          id: 'event-2',
          itemId: 'item-1',
          eventType: 'returned',
          toBuildingId: 'building-1',
          toLocationId: 'loc-2',
          toContainerId: null,
          toBuilding: { name: 'Home' },
          toLocation: { name: 'Office' },
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-02-01T10:00:00Z'),
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      expect(journey).toHaveLength(2);
      expect(journey[1].arrivalEventType).toBe('returned');
      expect(journey[1].locationName).toBe('Office');
    });
  });

  describe('edge cases', () => {
    it('handles events with only building (no location)', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'created',
          toBuildingId: 'building-1',
          toLocationId: null,
          toContainerId: null,
          toBuilding: { name: 'Storage Unit' },
          toLocation: null,
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-01T10:00:00Z'),
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      expect(journey).toHaveLength(1);
      expect(journey[0].buildingName).toBe('Storage Unit');
      expect(journey[0].locationName).toBeNull();
    });

    it('handles null building/location names gracefully', async () => {
      const events = [
        {
          id: 'event-1',
          itemId: 'item-1',
          eventType: 'created',
          toBuildingId: 'building-1',
          toLocationId: 'loc-1',
          toContainerId: null,
          toBuilding: null, // Deleted building
          toLocation: null, // Deleted location
          toContainer: null,
          metadata: null,
          evidencePhotoUrl: null,
          notes: null,
          createdAt: new Date('2024-01-01T10:00:00Z'),
        },
      ];

      mockDb.query.itemHistory.findMany.mockResolvedValue(events);

      const journey = await service.getLocationJourney('item-1');

      expect(journey).toHaveLength(1);
      expect(journey[0].buildingName).toBeNull();
      expect(journey[0].locationName).toBeNull();
      expect(journey[0].buildingId).toBe('building-1');
      expect(journey[0].locationId).toBe('loc-1');
    });
  });
});

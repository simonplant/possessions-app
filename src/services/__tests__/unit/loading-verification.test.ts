/**
 * LoadingVerificationService unit tests
 */

import { LoadingVerificationService } from '@/services/loading-verification';

// Mock the database
const mockDb = {
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  returning: jest.fn(),
  query: {
    movingProjects: {
      findFirst: jest.fn(),
    },
    containers: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    items: {
      findMany: jest.fn(),
    },
  },
};

describe('LoadingVerificationService', () => {
  let service: LoadingVerificationService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new LoadingVerificationService(mockDb as never);
  });

  describe('getLoadingState', () => {
    it('returns null for non-existent project', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.getLoadingState('project-1', 'user-1');

      expect(result).toBeNull();
    });

    it('returns loading state with containers from source location', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        fromLocationId: 'location-1',
        toLocationId: 'location-2',
        moveDate: '2026-02-01',
        notes: null,
        fromLocation: { id: 'location-1', name: 'Old House' },
        toLocation: { id: 'location-2', name: 'New House' },
      };

      const mockContainers = [
        {
          id: 'container-1',
          name: 'Box 1',
          type: 'box',
          description: 'Kitchen items',
          isSealed: true,
          items: [{ id: 'item-1' }, { id: 'item-2' }],
        },
        {
          id: 'container-2',
          name: 'Box 2',
          type: 'box',
          description: 'Books',
          isSealed: false,
          items: [{ id: 'item-3' }],
        },
      ];

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.getLoadingState('project-1', 'user-1');

      expect(result).not.toBeNull();
      expect(result!.projectId).toBe('project-1');
      expect(result!.projectName).toBe('My Move');
      expect(result!.fromLocationName).toBe('Old House');
      expect(result!.toLocationName).toBe('New House');
      expect(result!.containers).toHaveLength(2);
      expect(result!.containers[0].status).toBe('pending');
      expect(result!.containers[0].itemCount).toBe(2);
      expect(result!.loadedCount).toBe(0);
      expect(result!.totalCount).toBe(2);
      expect(result!.progress).toBe(0);
    });

    it('restores loaded containers from persisted state', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        fromLocationId: 'location-1',
        toLocationId: 'location-2',
        moveDate: '2026-02-01',
        notes: '[LOADING_STATE:{"loadedContainerIds":["container-1"],"loadedTimestamps":{"container-1":"2026-01-15T10:00:00.000Z"},"startedAt":"2026-01-15T09:00:00.000Z"}]',
        fromLocation: { id: 'location-1', name: 'Old House' },
        toLocation: { id: 'location-2', name: 'New House' },
      };

      const mockContainers = [
        {
          id: 'container-1',
          name: 'Box 1',
          type: 'box',
          description: null,
          isSealed: true,
          items: [],
        },
        {
          id: 'container-2',
          name: 'Box 2',
          type: 'box',
          description: null,
          isSealed: false,
          items: [],
        },
      ];

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.getLoadingState('project-1', 'user-1');

      expect(result).not.toBeNull();
      expect(result!.containers[0].status).toBe('loaded');
      expect(result!.containers[0].loadedAt).toEqual(new Date('2026-01-15T10:00:00.000Z'));
      expect(result!.containers[1].status).toBe('pending');
      expect(result!.loadedCount).toBe(1);
      expect(result!.progress).toBe(50);
      expect(result!.startedAt).toEqual(new Date('2026-01-15T09:00:00.000Z'));
    });
  });

  describe('markContainerLoaded', () => {
    it('returns error for non-existent project', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.markContainerLoaded('project-1', 'container-1', 'user-1');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('returns error for non-existent container', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        notes: null,
      });
      mockDb.query.containers.findFirst.mockResolvedValue(null);

      const result = await service.markContainerLoaded('project-1', 'container-1', 'user-1');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Container not found');
    });

    it('marks container as loaded and updates items to IN_TRANSIT', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        notes: null,
      };

      const mockContainer = {
        id: 'container-1',
        userId: 'user-1',
        name: 'Box 1',
        type: 'box',
        description: null,
        isSealed: true,
        items: [{ id: 'item-1' }],
      };

      const mockItems = [
        { id: 'item-1', state: 'PACKED' },
        { id: 'item-2', state: 'PACKED' },
      ];

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findFirst.mockResolvedValue(mockContainer);
      mockDb.query.items.findMany.mockResolvedValue(mockItems);
      mockDb.where.mockResolvedValue(undefined);

      const result = await service.markContainerLoaded('project-1', 'container-1', 'user-1');

      expect(result.success).toBe(true);
      expect(result.container).toBeDefined();
      expect(result.container!.name).toBe('Box 1');
      expect(result.container!.status).toBe('loaded');
      expect(mockDb.update).toHaveBeenCalled();
    });
  });

  describe('unmarkContainerLoaded', () => {
    it('returns error for non-existent project', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.unmarkContainerLoaded('project-1', 'container-1', 'user-1');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('reverts items back to PACKED state', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        notes: '[LOADING_STATE:{"loadedContainerIds":["container-1"],"loadedTimestamps":{"container-1":"2026-01-15T10:00:00.000Z"}}]',
      };

      const mockItems = [{ id: 'item-1', state: 'IN_TRANSIT' }];

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.items.findMany.mockResolvedValue(mockItems);
      mockDb.where.mockResolvedValue(undefined);

      const result = await service.unmarkContainerLoaded('project-1', 'container-1', 'user-1');

      expect(result.success).toBe(true);
      expect(mockDb.update).toHaveBeenCalled();
    });
  });

  describe('generateManifest', () => {
    it('returns null for non-existent project', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.generateManifest('project-1', 'user-1');

      expect(result).toBeNull();
    });

    it('generates manifest with loaded and missing containers', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        fromLocationId: 'location-1',
        toLocationId: 'location-2',
        moveDate: '2026-02-01',
        notes: '[LOADING_STATE:{"loadedContainerIds":["container-1"],"loadedTimestamps":{"container-1":"2026-01-15T10:00:00.000Z"}}]',
        fromLocation: { id: 'location-1', name: 'Old House' },
        toLocation: { id: 'location-2', name: 'New House' },
      };

      const mockContainers = [
        {
          id: 'container-1',
          name: 'Box 1',
          type: 'box',
          description: null,
          isSealed: true,
          items: [{ id: 'item-1' }],
        },
        {
          id: 'container-2',
          name: 'Box 2',
          type: 'box',
          description: null,
          isSealed: false,
          items: [],
        },
      ];

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.generateManifest('project-1', 'user-1');

      expect(result).not.toBeNull();
      expect(result!.projectName).toBe('My Move');
      expect(result!.fromLocation).toBe('Old House');
      expect(result!.toLocation).toBe('New House');
      expect(result!.totalContainers).toBe(2);
      expect(result!.loadedContainers).toBe(1);
      expect(result!.missingContainers).toEqual(['Box 2']);
      expect(result!.containers).toHaveLength(1);
      expect(result!.containers[0].containerName).toBe('Box 1');
    });
  });

  describe('cancelLoading', () => {
    it('returns error for non-existent project', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.cancelLoading('project-1', 'user-1');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('reverts all loaded containers and clears state', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        notes: '[LOADING_STATE:{"loadedContainerIds":["container-1","container-2"],"loadedTimestamps":{}}]',
      };

      const mockItems = [{ id: 'item-1' }, { id: 'item-2' }];

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.items.findMany.mockResolvedValue(mockItems);
      mockDb.where.mockResolvedValue(undefined);

      const result = await service.cancelLoading('project-1', 'user-1');

      expect(result.success).toBe(true);
      expect(mockDb.update).toHaveBeenCalled();
    });
  });

  describe('getContainerByQRScan', () => {
    it('returns error for non-existent project', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.getContainerByQRScan('project-1', 'container-1', 'user-1');

      expect(result.found).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('returns error for non-existent container', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
        notes: null,
      });
      mockDb.query.containers.findFirst.mockResolvedValue(null);

      const result = await service.getContainerByQRScan('project-1', 'container-1', 'user-1');

      expect(result.found).toBe(false);
      expect(result.error).toBe('Container not found');
    });

    it('returns error if container is not at source location', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
        notes: null,
      });
      mockDb.query.containers.findFirst.mockResolvedValue({
        id: 'container-1',
        userId: 'user-1',
        currentLocationId: 'location-2', // Different location
        name: 'Box 1',
        items: [],
      });

      const result = await service.getContainerByQRScan('project-1', 'container-1', 'user-1');

      expect(result.found).toBe(false);
      expect(result.error).toBe('Container is not at the source location for this move');
    });

    it('returns container info for valid QR scan', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
        notes: null,
      });
      mockDb.query.containers.findFirst.mockResolvedValue({
        id: 'container-1',
        userId: 'user-1',
        currentLocationId: 'location-1',
        name: 'Box 1',
        type: 'box',
        description: 'Kitchen items',
        isSealed: true,
        items: [{ id: 'item-1' }, { id: 'item-2' }],
      });

      const result = await service.getContainerByQRScan('project-1', 'container-1', 'user-1');

      expect(result.found).toBe(true);
      expect(result.container).toBeDefined();
      expect(result.container!.name).toBe('Box 1');
      expect(result.container!.status).toBe('pending');
      expect(result.container!.itemCount).toBe(2);
    });
  });
});

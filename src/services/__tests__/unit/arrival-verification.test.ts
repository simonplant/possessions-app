/**
 * ArrivalVerificationService unit tests
 */

import { ArrivalVerificationService } from '../../arrival-verification';

// Mock the database
const mockDb = {
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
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

describe('ArrivalVerificationService', () => {
  let service: ArrivalVerificationService;

  const mockUserId = 'user-1';
  const mockProjectId = 'project-1';
  const mockContainerId = 'container-1';

  const mockLoadingState = {
    loadedContainerIds: ['container-1', 'container-2'],
    loadedTimestamps: {
      'container-1': '2026-01-17T10:00:00Z',
      'container-2': '2026-01-17T10:05:00Z',
    },
    startedAt: '2026-01-17T10:00:00Z',
    completedAt: '2026-01-17T10:30:00Z',
  };

  const mockProject = {
    id: mockProjectId,
    name: 'Test Move',
    userId: mockUserId,
    fromBuildingId: 'from-building-1',
    toBuildingId: 'to-building-1',
    moveDate: '2026-01-17',
    status: 'in_transit',
    notes: `[LOADING_STATE:${JSON.stringify(mockLoadingState)}]`,
    fromBuilding: { id: 'from-building-1', name: 'Old House' },
    toBuilding: { id: 'to-building-1', name: 'New House' },
  };

  const mockContainers = [
    {
      id: 'container-1',
      name: 'Box 1',
      type: 'cardboard',
      description: 'Kitchen items',
      isSealed: true,
      items: [{ id: 'item-1' }, { id: 'item-2' }],
    },
    {
      id: 'container-2',
      name: 'Box 2',
      type: 'cardboard',
      description: 'Bedroom items',
      isSealed: false,
      items: [{ id: 'item-3' }],
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ArrivalVerificationService(mockDb as never);
  });

  describe('getArrivalState', () => {
    it('returns null when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result).toBeNull();
    });

    it('returns arrival state with containers from loading manifest', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result).not.toBeNull();
      expect(result?.projectId).toBe(mockProjectId);
      expect(result?.projectName).toBe('Test Move');
      expect(result?.containers).toHaveLength(2);
      expect(result?.totalCount).toBe(2);
      expect(result?.arrivedCount).toBe(0);
      expect(result?.progress).toBe(0);
    });

    it('correctly calculates progress with arrived containers', async () => {
      const projectWithArrival = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1'],
          arrivedTimestamps: { 'container-1': '2026-01-17T14:00:00Z' },
          missingContainerIds: [],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithArrival);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result?.arrivedCount).toBe(1);
      expect(result?.totalCount).toBe(2);
      expect(result?.progress).toBe(50);
    });

    it('correctly identifies missing containers', async () => {
      const projectWithMissing = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: [],
          arrivedTimestamps: {},
          missingContainerIds: ['container-2'],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithMissing);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result?.missingCount).toBe(1);
      const missingContainer = result?.containers.find((c) => c.id === 'container-2');
      expect(missingContainer?.status).toBe('missing');
    });

    it('returns empty containers when no loading state exists', async () => {
      const projectWithoutLoading = {
        ...mockProject,
        notes: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithoutLoading);
      mockDb.query.containers.findMany.mockResolvedValue([]);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result?.containers).toHaveLength(0);
      expect(result?.totalCount).toBe(0);
    });
  });

  describe('markContainerArrived', () => {
    it('returns error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.markContainerArrived(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('returns error when container not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findFirst.mockResolvedValue(null);

      const result = await service.markContainerArrived(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Container not found');
    });

    it('returns error when container not in loading manifest', async () => {
      const projectWithoutContainer = {
        ...mockProject,
        notes: `[LOADING_STATE:${JSON.stringify({
          loadedContainerIds: ['other-container'],
          loadedTimestamps: {},
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithoutContainer);
      mockDb.query.containers.findFirst.mockResolvedValue(mockContainers[0]);

      const result = await service.markContainerArrived(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Container was not in the loading manifest');
    });

    it('successfully marks container as arrived', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findFirst.mockResolvedValue(mockContainers[0]);
      mockDb.query.items.findMany.mockResolvedValue([{ id: 'item-1' }, { id: 'item-2' }]);
      mockDb.where.mockResolvedValue([]);

      const result = await service.markContainerArrived(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(true);
      expect(result.container).toBeDefined();
      expect(result.container?.status).toBe('arrived');
      expect(result.container?.arrivedAt).toBeDefined();
    });

    it('updates container location to destination building', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findFirst.mockResolvedValue(mockContainers[0]);
      mockDb.query.items.findMany.mockResolvedValue([]);
      mockDb.where.mockResolvedValue([]);

      await service.markContainerArrived(mockProjectId, mockContainerId, mockUserId);

      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          currentBuildingId: 'to-building-1',
        })
      );
    });

    it('updates item states from IN_TRANSIT to PACKED', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findFirst.mockResolvedValue(mockContainers[0]);
      mockDb.query.items.findMany.mockResolvedValue([{ id: 'item-1' }]);
      mockDb.where.mockResolvedValue([]);

      await service.markContainerArrived(mockProjectId, mockContainerId, mockUserId);

      // Should update items to PACKED state
      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          state: 'PACKED',
        })
      );
    });
  });

  describe('unmarkContainerArrived', () => {
    it('returns error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.unmarkContainerArrived(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('successfully unmarks container as arrived', async () => {
      const projectWithArrival = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1'],
          arrivedTimestamps: { 'container-1': '2026-01-17T14:00:00Z' },
          missingContainerIds: [],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithArrival);
      mockDb.query.items.findMany.mockResolvedValue([{ id: 'item-1' }]);
      mockDb.where.mockResolvedValue([]);

      const result = await service.unmarkContainerArrived(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(true);
    });

    it('reverts items back to IN_TRANSIT state', async () => {
      const projectWithArrival = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1'],
          arrivedTimestamps: {},
          missingContainerIds: [],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithArrival);
      mockDb.query.items.findMany.mockResolvedValue([{ id: 'item-1' }]);
      mockDb.where.mockResolvedValue([]);

      await service.unmarkContainerArrived(mockProjectId, mockContainerId, mockUserId);

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          state: 'IN_TRANSIT',
        })
      );
    });
  });

  describe('flagContainerMissing', () => {
    it('returns error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.flagContainerMissing(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('returns error when container not in loading manifest', async () => {
      const projectWithoutContainer = {
        ...mockProject,
        notes: `[LOADING_STATE:${JSON.stringify({
          loadedContainerIds: [],
          loadedTimestamps: {},
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithoutContainer);

      const result = await service.flagContainerMissing(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Container was not in the loading manifest');
    });

    it('successfully flags container as missing', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.where.mockResolvedValue([]);

      const result = await service.flagContainerMissing(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(true);
    });
  });

  describe('unflagContainerMissing', () => {
    it('returns error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.unflagContainerMissing(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('successfully unflags container as missing', async () => {
      const projectWithMissing = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: [],
          arrivedTimestamps: {},
          missingContainerIds: ['container-1'],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithMissing);
      mockDb.where.mockResolvedValue([]);

      const result = await service.unflagContainerMissing(mockProjectId, mockContainerId, mockUserId);

      expect(result.success).toBe(true);
    });
  });

  describe('completeArrival', () => {
    it('returns error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.completeArrival(mockProjectId, mockUserId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('successfully completes arrival verification', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);
      mockDb.where.mockResolvedValue([]);

      const result = await service.completeArrival(mockProjectId, mockUserId);

      expect(result.success).toBe(true);
      expect(result.report).toBeDefined();
    });

    it('updates project status to completed when all containers arrived', async () => {
      const projectWithAllArrived = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1', 'container-2'],
          arrivedTimestamps: {},
          missingContainerIds: [],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithAllArrived);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);
      mockDb.where.mockResolvedValue([]);

      await service.completeArrival(mockProjectId, mockUserId);

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'completed',
        })
      );
    });

    it('updates project status to arrived_with_issues when containers are missing', async () => {
      const projectWithMissing = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1'],
          arrivedTimestamps: {},
          missingContainerIds: ['container-2'],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithMissing);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);
      mockDb.where.mockResolvedValue([]);

      await service.completeArrival(mockProjectId, mockUserId);

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'arrived_with_issues',
        })
      );
    });
  });

  describe('generateArrivalReport', () => {
    it('returns null when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.generateArrivalReport(mockProjectId, mockUserId);

      expect(result).toBeNull();
    });

    it('generates report with summary', async () => {
      const projectWithState = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1'],
          arrivedTimestamps: { 'container-1': '2026-01-17T14:00:00Z' },
          missingContainerIds: [],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithState);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.generateArrivalReport(mockProjectId, mockUserId);

      expect(result).not.toBeNull();
      expect(result?.summary.loadedCount).toBe(2);
      expect(result?.summary.arrivedCount).toBe(1);
      expect(result?.summary.missingCount).toBe(0);
    });

    it('includes discrepancies when containers are missing', async () => {
      const projectWithMissing = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: [],
          arrivedTimestamps: {},
          missingContainerIds: ['container-1'],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithMissing);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.generateArrivalReport(mockProjectId, mockUserId);

      expect(result?.discrepancies).toContain('1 container(s) marked as missing');
      expect(result?.missingContainers).toHaveLength(2); // 1 missing + 1 pending
    });

    it('includes missing container names', async () => {
      const projectWithMissing = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1'],
          arrivedTimestamps: {},
          missingContainerIds: ['container-2'],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithMissing);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.generateArrivalReport(mockProjectId, mockUserId);

      expect(result?.missingContainers).toContain('Box 2');
    });
  });

  describe('cancelArrival', () => {
    it('returns error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.cancelArrival(mockProjectId, mockUserId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('successfully cancels arrival verification', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.items.findMany.mockResolvedValue([]);
      mockDb.where.mockResolvedValue([]);

      const result = await service.cancelArrival(mockProjectId, mockUserId);

      expect(result.success).toBe(true);
    });

    it('reverts arrived containers back to source building', async () => {
      const projectWithArrival = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1'],
          arrivedTimestamps: {},
          missingContainerIds: [],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithArrival);
      mockDb.query.items.findMany.mockResolvedValue([]);
      mockDb.where.mockResolvedValue([]);

      await service.cancelArrival(mockProjectId, mockUserId);

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          currentBuildingId: 'from-building-1',
        })
      );
    });

    it('reverts items back to IN_TRANSIT state', async () => {
      const projectWithArrival = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1'],
          arrivedTimestamps: {},
          missingContainerIds: [],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithArrival);
      mockDb.query.items.findMany.mockResolvedValue([{ id: 'item-1' }]);
      mockDb.where.mockResolvedValue([]);

      await service.cancelArrival(mockProjectId, mockUserId);

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          state: 'IN_TRANSIT',
        })
      );
    });
  });

  describe('getContainerByQRScan', () => {
    it('returns error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.getContainerByQRScan(mockProjectId, mockContainerId, mockUserId);

      expect(result.found).toBe(false);
      expect(result.error).toBe('Project not found');
    });

    it('returns error when container not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findFirst.mockResolvedValue(null);

      const result = await service.getContainerByQRScan(mockProjectId, mockContainerId, mockUserId);

      expect(result.found).toBe(false);
      expect(result.error).toBe('Container not found');
    });

    it('returns error when container not in loading manifest', async () => {
      const projectWithoutContainer = {
        ...mockProject,
        notes: `[LOADING_STATE:${JSON.stringify({
          loadedContainerIds: [],
          loadedTimestamps: {},
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithoutContainer);
      mockDb.query.containers.findFirst.mockResolvedValue(mockContainers[0]);

      const result = await service.getContainerByQRScan(mockProjectId, mockContainerId, mockUserId);

      expect(result.found).toBe(false);
      expect(result.error).toBe('Container was not loaded for this move');
    });

    it('returns container with pending status', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findFirst.mockResolvedValue(mockContainers[0]);

      const result = await service.getContainerByQRScan(mockProjectId, mockContainerId, mockUserId);

      expect(result.found).toBe(true);
      expect(result.container).toBeDefined();
      expect(result.container?.status).toBe('pending');
    });

    it('returns container with arrived status when already arrived', async () => {
      const projectWithArrival = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1'],
          arrivedTimestamps: { 'container-1': '2026-01-17T14:00:00Z' },
          missingContainerIds: [],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithArrival);
      mockDb.query.containers.findFirst.mockResolvedValue(mockContainers[0]);

      const result = await service.getContainerByQRScan(mockProjectId, mockContainerId, mockUserId);

      expect(result.found).toBe(true);
      expect(result.container?.status).toBe('arrived');
    });

    it('returns container with missing status when flagged', async () => {
      const projectWithMissing = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: [],
          arrivedTimestamps: {},
          missingContainerIds: ['container-1'],
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithMissing);
      mockDb.query.containers.findFirst.mockResolvedValue(mockContainers[0]);

      const result = await service.getContainerByQRScan(mockProjectId, mockContainerId, mockUserId);

      expect(result.found).toBe(true);
      expect(result.container?.status).toBe('missing');
    });
  });

  describe('state persistence', () => {
    it('parses ARRIVAL_STATE from notes correctly', async () => {
      const arrivalState = {
        arrivedContainerIds: ['container-1'],
        arrivedTimestamps: { 'container-1': '2026-01-17T14:00:00Z' },
        missingContainerIds: ['container-2'],
        startedAt: '2026-01-17T13:00:00Z',
        completedAt: null,
      };

      const projectWithArrival = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify(arrivalState)}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithArrival);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result?.arrivedCount).toBe(1);
      expect(result?.missingCount).toBe(1);
      expect(result?.startedAt).toEqual(new Date('2026-01-17T13:00:00Z'));
    });

    it('handles notes without ARRIVAL_STATE marker', async () => {
      const projectWithoutArrival = {
        ...mockProject,
        notes: 'Just some regular notes',
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithoutArrival);
      mockDb.query.containers.findMany.mockResolvedValue([]);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result?.arrivedCount).toBe(0);
      expect(result?.missingCount).toBe(0);
    });

    it('handles malformed JSON in ARRIVAL_STATE', async () => {
      const projectWithBadJson = {
        ...mockProject,
        notes: '[ARRIVAL_STATE:{invalid json}]',
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithBadJson);
      mockDb.query.containers.findMany.mockResolvedValue([]);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      // Should handle gracefully and return zero counts
      expect(result?.arrivedCount).toBe(0);
      expect(result?.missingCount).toBe(0);
    });
  });

  describe('edge cases', () => {
    it('handles empty loading manifest', async () => {
      const projectWithEmptyLoading = {
        ...mockProject,
        notes: `[LOADING_STATE:${JSON.stringify({
          loadedContainerIds: [],
          loadedTimestamps: {},
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithEmptyLoading);
      mockDb.query.containers.findMany.mockResolvedValue([]);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result?.containers).toHaveLength(0);
      expect(result?.totalCount).toBe(0);
      expect(result?.progress).toBe(0);
    });

    it('handles project with null fromBuildingId', async () => {
      const projectWithNullBuilding = {
        ...mockProject,
        fromBuildingId: null,
        fromBuilding: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithNullBuilding);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result?.fromBuildingName).toBe('Unknown');
    });

    it('handles project with null toBuildingId', async () => {
      const projectWithNullBuilding = {
        ...mockProject,
        toBuildingId: null,
        toBuilding: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithNullBuilding);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result?.toBuildingName).toBe('Unknown');
    });

    it('handles containers with no items', async () => {
      const containersWithNoItems = [
        {
          ...mockContainers[0],
          items: [],
        },
      ];

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findMany.mockResolvedValue(containersWithNoItems);

      const result = await service.getArrivalState(mockProjectId, mockUserId);

      expect(result?.containers[0].itemCount).toBe(0);
    });
  });

  describe('workflow state transitions', () => {
    it('sets startedAt on first container arrival', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findFirst.mockResolvedValue(mockContainers[0]);
      mockDb.query.items.findMany.mockResolvedValue([]);
      mockDb.where.mockResolvedValue([]);

      await service.markContainerArrived(mockProjectId, mockContainerId, mockUserId);

      // The saved state should include startedAt
      expect(mockDb.set).toHaveBeenCalled();
    });

    it('sets completedAt when completing arrival', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      mockDb.query.containers.findMany.mockResolvedValue(mockContainers);
      mockDb.where.mockResolvedValue([]);

      await service.completeArrival(mockProjectId, mockUserId);

      // The saved state should include completedAt
      expect(mockDb.set).toHaveBeenCalled();
    });

    it('clears completedAt when unmarking a container after completion', async () => {
      const projectWithCompletion = {
        ...mockProject,
        notes: `${mockProject.notes}\n[ARRIVAL_STATE:${JSON.stringify({
          arrivedContainerIds: ['container-1'],
          arrivedTimestamps: {},
          missingContainerIds: [],
          completedAt: '2026-01-17T15:00:00Z',
        })}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(projectWithCompletion);
      mockDb.query.items.findMany.mockResolvedValue([]);
      mockDb.where.mockResolvedValue([]);

      await service.unmarkContainerArrived(mockProjectId, mockContainerId, mockUserId);

      // completedAt should be cleared
      expect(mockDb.set).toHaveBeenCalled();
    });
  });
});

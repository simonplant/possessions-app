import { MovingService } from '../index';

// Mock the database
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb: any = {
  insert: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: jest.fn(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  query: {
    movingProjects: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    movingTasks: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  },
};

describe('MovingService', () => {
  let service: MovingService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MovingService(mockDb);
  });

  describe('calculateSuppliesForItemCount', () => {
    it('returns minimum supplies for zero items', () => {
      const result = service.calculateSuppliesForItemCount(0);

      expect(result.totalItems).toBe(0);
      expect(result.estimatedBoxes.small).toBeGreaterThanOrEqual(1);
      expect(result.estimatedBoxes.medium).toBeGreaterThanOrEqual(1);
      expect(result.estimatedBoxes.large).toBeGreaterThanOrEqual(1);
      expect(result.supplies.length).toBeGreaterThan(0);
    });

    it('returns correct supplies for small inventory (10 items)', () => {
      const result = service.calculateSuppliesForItemCount(10);

      expect(result.totalItems).toBe(10);
      // ~10 items / 5 per box = 2 total boxes
      const totalBoxes =
        result.estimatedBoxes.small + result.estimatedBoxes.medium + result.estimatedBoxes.large;
      expect(totalBoxes).toBeGreaterThanOrEqual(2);
      expect(totalBoxes).toBeLessThanOrEqual(5);
    });

    it('returns correct supplies for medium inventory (50 items)', () => {
      const result = service.calculateSuppliesForItemCount(50);

      expect(result.totalItems).toBe(50);
      // ~50 items / 5 per box = 10 total boxes
      const totalBoxes =
        result.estimatedBoxes.small + result.estimatedBoxes.medium + result.estimatedBoxes.large;
      expect(totalBoxes).toBeGreaterThanOrEqual(8);
      expect(totalBoxes).toBeLessThanOrEqual(15);
    });

    it('returns correct supplies for large inventory (200 items)', () => {
      const result = service.calculateSuppliesForItemCount(200);

      expect(result.totalItems).toBe(200);
      // ~200 items / 5 per box = 40 total boxes
      const totalBoxes =
        result.estimatedBoxes.small + result.estimatedBoxes.medium + result.estimatedBoxes.large;
      expect(totalBoxes).toBeGreaterThanOrEqual(35);
      expect(totalBoxes).toBeLessThanOrEqual(50);
    });

    it('includes all required supply categories', () => {
      const result = service.calculateSuppliesForItemCount(50);

      const categories = new Set(result.supplies.map((s) => s.category));
      expect(categories.has('boxes')).toBe(true);
      expect(categories.has('packing')).toBe(true);
      expect(categories.has('tools')).toBe(true);
      expect(categories.has('miscellaneous')).toBe(true);
    });

    it('includes box types (small, medium, large)', () => {
      const result = service.calculateSuppliesForItemCount(50);

      const boxSupplies = result.supplies.filter((s) => s.category === 'boxes');
      expect(boxSupplies.length).toBe(3); // Small, Medium, Large boxes
    });

    it('includes essential packing materials', () => {
      const result = service.calculateSuppliesForItemCount(50);

      const packingNames = result.supplies.filter((s) => s.category === 'packing').map((s) => s.name);
      expect(packingNames.some((n) => n.includes('Paper'))).toBe(true);
      expect(packingNames.some((n) => n.includes('Bubble'))).toBe(true);
      expect(packingNames.some((n) => n.includes('Tape'))).toBe(true);
    });

    it('includes essential tools', () => {
      const result = service.calculateSuppliesForItemCount(50);

      const toolNames = result.supplies.filter((s) => s.category === 'tools').map((s) => s.name);
      expect(toolNames.some((n) => n.includes('Dispenser'))).toBe(true);
      expect(toolNames.some((n) => n.includes('Cutter'))).toBe(true);
      expect(toolNames.some((n) => n.includes('Marker'))).toBe(true);
    });

    it('scales packing tape with box count', () => {
      const smallResult = service.calculateSuppliesForItemCount(10);
      const largeResult = service.calculateSuppliesForItemCount(200);

      const smallTape = smallResult.supplies.find((s) => s.name.includes('Tape Rolls'));
      const largeTape = largeResult.supplies.find((s) => s.name.includes('Tape Rolls'));

      expect(largeTape!.quantity).toBeGreaterThan(smallTape!.quantity);
    });

    it('returns supplies with notes where applicable', () => {
      const result = service.calculateSuppliesForItemCount(50);

      const withNotes = result.supplies.filter((s) => s.notes);
      expect(withNotes.length).toBeGreaterThan(0);
    });

    it('distributes boxes roughly 30/40/30 small/medium/large', () => {
      const result = service.calculateSuppliesForItemCount(100);

      const { small, medium, large } = result.estimatedBoxes;
      const total = small + medium + large;

      // Check approximate ratios (allow some tolerance due to rounding)
      const smallRatio = small / total;
      const mediumRatio = medium / total;
      const largeRatio = large / total;

      expect(smallRatio).toBeGreaterThanOrEqual(0.2);
      expect(smallRatio).toBeLessThanOrEqual(0.4);
      expect(mediumRatio).toBeGreaterThanOrEqual(0.3);
      expect(mediumRatio).toBeLessThanOrEqual(0.5);
      expect(largeRatio).toBeGreaterThanOrEqual(0.2);
      expect(largeRatio).toBeLessThanOrEqual(0.4);
    });
  });

  describe('generateSupplyList', () => {
    it('generates supply list for items at a specific location', async () => {
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 25 }]);

      const result = await service.generateSupplyList('user-1', 'location-1');

      expect(result.totalItems).toBe(25);
      expect(result.supplies.length).toBeGreaterThan(0);
    });

    it('generates supply list for all user items when no location specified', async () => {
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 100 }]);

      const result = await service.generateSupplyList('user-1');

      expect(result.totalItems).toBe(100);
      expect(result.supplies.length).toBeGreaterThan(0);
    });

    it('handles zero items gracefully', async () => {
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 0 }]);

      const result = await service.generateSupplyList('user-1', 'location-1');

      expect(result.totalItems).toBe(0);
      expect(result.supplies.length).toBeGreaterThan(0); // Still provides minimum supplies
    });

    it('handles null count result gracefully', async () => {
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([null]);

      const result = await service.generateSupplyList('user-1', 'location-1');

      expect(result.totalItems).toBe(0);
    });
  });

  describe('createProject', () => {
    it('creates a moving project', async () => {
      const projectData = {
        userId: 'user-1',
        name: 'House Move',
        description: 'Moving to new house',
      };

      mockDb.returning.mockResolvedValue([{ id: 'project-1', ...projectData }]);

      const result = await service.createProject(projectData);

      expect(mockDb.insert).toHaveBeenCalled();
      expect(result).toEqual(expect.objectContaining({ name: 'House Move' }));
    });
  });

  describe('getProjectProgress', () => {
    it('returns 0 for project with no tasks', async () => {
      mockDb.query.movingTasks.findMany.mockResolvedValue([]);

      const result = await service.getProjectProgress('project-1');

      expect(result).toBe(0);
    });

    it('calculates correct progress percentage', async () => {
      mockDb.query.movingTasks.findMany.mockResolvedValue([
        { id: '1', isCompleted: true },
        { id: '2', isCompleted: true },
        { id: '3', isCompleted: false },
        { id: '4', isCompleted: false },
      ]);

      const result = await service.getProjectProgress('project-1');

      expect(result).toBe(50);
    });

    it('returns 100 when all tasks completed', async () => {
      mockDb.query.movingTasks.findMany.mockResolvedValue([
        { id: '1', isCompleted: true },
        { id: '2', isCompleted: true },
        { id: '3', isCompleted: true },
      ]);

      const result = await service.getProjectProgress('project-1');

      expect(result).toBe(100);
    });

    it('rounds progress to nearest integer', async () => {
      mockDb.query.movingTasks.findMany.mockResolvedValue([
        { id: '1', isCompleted: true },
        { id: '2', isCompleted: false },
        { id: '3', isCompleted: false },
      ]);

      const result = await service.getProjectProgress('project-1');

      expect(result).toBe(33); // 1/3 = 33.33% rounded to 33
    });
  });

  describe('createProjectWithDefaultTasks', () => {
    it('creates project with 14 default tasks', async () => {
      mockDb.returning.mockResolvedValue([{ id: 'project-1', name: 'House Move' }]);

      await service.createProjectWithDefaultTasks({
        userId: 'user-1',
        name: 'House Move',
      });

      // Should call insert 15 times: 1 for project + 14 for tasks
      expect(mockDb.insert).toHaveBeenCalledTimes(15);
    });

    it('creates project in planning status', async () => {
      mockDb.returning.mockResolvedValue([{ id: 'project-1', name: 'House Move' }]);

      await service.createProjectWithDefaultTasks({
        userId: 'user-1',
        name: 'House Move',
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'planning',
        })
      );
    });
  });

  describe('getProjectsNeedingReminders', () => {
    it('returns empty array when no active projects', async () => {
      mockDb.query.movingProjects.findMany.mockResolvedValue([]);

      const result = await service.getProjectsNeedingReminders('user-1');

      expect(result).toEqual([]);
    });

    it('filters out projects without move date', async () => {
      mockDb.query.movingProjects.findMany.mockResolvedValue([
        { id: 'project-1', moveDate: null, status: 'planning' },
      ]);

      const result = await service.getProjectsNeedingReminders('user-1');

      expect(result).toEqual([]);
    });

    it('filters out dismissed projects', async () => {
      mockDb.query.movingProjects.findMany.mockResolvedValue([
        {
          id: 'project-1',
          moveDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          status: 'planning',
          promptDismissedAt: new Date(),
        },
      ]);

      const result = await service.getProjectsNeedingReminders('user-1');

      expect(result).toEqual([]);
    });

    it('filters out completed/cancelled projects', async () => {
      mockDb.query.movingProjects.findMany.mockResolvedValue([
        {
          id: 'project-1',
          moveDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          status: 'completed',
        },
        {
          id: 'project-2',
          moveDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          status: 'cancelled',
        },
      ]);

      const result = await service.getProjectsNeedingReminders('user-1');

      expect(result).toEqual([]);
    });

    it('returns projects within 14-day window', async () => {
      const moveDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
      mockDb.query.movingProjects.findMany.mockResolvedValue([
        {
          id: 'project-1',
          moveDate,
          status: 'planning',
          promptDismissedAt: null,
          promptSnoozedUntil: null,
        },
      ]);

      const result = await service.getProjectsNeedingReminders('user-1');

      expect(result.length).toBe(1);
      expect(result[0].id).toBe('project-1');
    });
  });
});

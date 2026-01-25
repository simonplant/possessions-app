/**
 * AddressChangeChecklistService Tests
 */
import { AddressChangeChecklistService } from '../../address-change-checklist';

// Mock database
const mockDb = {
  query: {
    movingProjects: {
      findFirst: jest.fn(),
    },
  },
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  where: jest.fn().mockResolvedValue(undefined),
};

describe('AddressChangeChecklistService', () => {
  let service: AddressChangeChecklistService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new AddressChangeChecklistService(mockDb as any);
  });

  describe('generateChecklist', () => {
    it('returns empty checklist for non-existent project', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.generateChecklist('project-1', 'user-1');

      expect(result.projectId).toBe('project-1');
      expect(result.items).toHaveLength(0);
      expect(result.totalCount).toBe(0);
      expect(result.progress).toBe(0);
    });

    it('generates checklist with all address change types', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        moveDate: '2026-02-15',
        fromLocation: { id: 'loc-1', name: 'Old House' },
        toLocation: { id: 'loc-2', name: 'New House' },
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.generateChecklist('project-1', 'user-1');

      expect(result.projectId).toBe('project-1');
      expect(result.projectName).toBe('My Move');
      expect(result.moveDate).toBe('2026-02-15');
      expect(result.fromLocation?.name).toBe('Old House');
      expect(result.toLocation?.name).toBe('New House');
      expect(result.items.length).toBeGreaterThan(0);
      expect(result.totalCount).toBe(result.items.length);
    });

    it('includes USPS change of address item', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        fromLocation: null,
        toLocation: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.generateChecklist('project-1', 'user-1');

      const uspsItem = result.items.find((item) => item.type === 'usps');
      expect(uspsItem).toBeDefined();
      expect(uspsItem?.title).toContain('USPS');
      expect(uspsItem?.externalUrl).toContain('usps.com');
      expect(uspsItem?.priority).toBe('critical');
    });

    it('includes DMV items', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        fromLocation: null,
        toLocation: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.generateChecklist('project-1', 'user-1');

      const dmvItems = result.items.filter((item) => item.type === 'dmv');
      expect(dmvItems.length).toBeGreaterThanOrEqual(2);
      expect(dmvItems.some((item) => item.title.includes('License'))).toBe(true);
      expect(dmvItems.some((item) => item.title.includes('Vehicle'))).toBe(true);
    });

    it('includes voter registration item', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        fromLocation: null,
        toLocation: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.generateChecklist('project-1', 'user-1');

      const voterItem = result.items.find((item) => item.type === 'voter');
      expect(voterItem).toBeDefined();
      expect(voterItem?.externalUrl).toContain('vote.gov');
    });

    it('includes insurance items', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        fromLocation: null,
        toLocation: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.generateChecklist('project-1', 'user-1');

      const insuranceItems = result.items.filter((item) => item.type === 'insurance');
      expect(insuranceItems.length).toBeGreaterThanOrEqual(4);
      expect(insuranceItems.some((item) => item.title.includes('Auto'))).toBe(true);
      expect(insuranceItems.some((item) => item.title.includes('Health'))).toBe(true);
    });

    it('includes utility items', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        fromLocation: null,
        toLocation: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.generateChecklist('project-1', 'user-1');

      const utilityItems = result.items.filter((item) => item.type === 'utility');
      expect(utilityItems.length).toBeGreaterThanOrEqual(5);
      expect(utilityItems.some((item) => item.title.includes('Electric'))).toBe(true);
      expect(utilityItems.some((item) => item.title.includes('Gas'))).toBe(true);
      expect(utilityItems.some((item) => item.title.includes('Water'))).toBe(true);
      expect(utilityItems.some((item) => item.title.includes('Internet'))).toBe(true);
    });

    it('sorts items by priority', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        fromLocation: null,
        toLocation: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.generateChecklist('project-1', 'user-1');

      const priorities = result.items.map((item) => item.priority);
      const priorityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

      for (let i = 1; i < priorities.length; i++) {
        const prev = priorityOrder[priorities[i - 1]];
        const curr = priorityOrder[priorities[i]];
        expect(prev).toBeLessThanOrEqual(curr);
      }
    });

    it('paginates results correctly', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        fromLocation: null,
        toLocation: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.generateChecklist('project-1', 'user-1', {
        page: 1,
        limit: 5,
      });

      expect(result.items.length).toBeLessThanOrEqual(5);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(5);
      expect(result.pagination.totalItems).toBeGreaterThan(5);
      expect(result.pagination.hasMore).toBe(true);
    });
  });

  describe('updateItem', () => {
    it('marks item as completed', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.updateItem('project-1', 'usps-forward-project-1', 'user-1', {
        isCompleted: true,
      });

      expect(result.success).toBe(true);
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('marks item as incomplete', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes:
          '[ADDRESS_CHANGE_STATE:{"completedItemIds":["usps-forward-project-1"],"itemNotes":{}}]',
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.updateItem('project-1', 'usps-forward-project-1', 'user-1', {
        isCompleted: false,
      });

      expect(result.success).toBe(true);
    });

    it('adds notes to item', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.updateItem('project-1', 'usps-forward-project-1', 'user-1', {
        notes: 'Completed online, confirmation #12345',
      });

      expect(result.success).toBe(true);
    });

    it('returns failure for non-existent project', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.updateItem('project-1', 'usps-forward-project-1', 'user-1', {
        isCompleted: true,
      });

      expect(result.success).toBe(false);
    });
  });

  describe('getChecklistState', () => {
    it('returns null for non-existent project', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const result = await service.getChecklistState('project-1', 'user-1');

      expect(result).toBeNull();
    });

    it('returns null when no state saved', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes: 'Some other notes',
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.getChecklistState('project-1', 'user-1');

      expect(result).toBeNull();
    });

    it('parses saved state from notes', async () => {
      const savedState = {
        completedItemIds: ['usps-forward-project-1', 'dmv-license-project-1'],
        itemNotes: { 'usps-forward-project-1': 'Done!' },
      };

      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes: `Some notes\n[ADDRESS_CHANGE_STATE:${JSON.stringify(savedState)}]`,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const result = await service.getChecklistState('project-1', 'user-1');

      expect(result).toEqual(savedState);
    });
  });

  describe('saveChecklistState', () => {
    it('saves state to project notes', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const success = await service.saveChecklistState('project-1', 'user-1', {
        completedItemIds: ['usps-forward-project-1'],
        itemNotes: {},
      });

      expect(success).toBe(true);
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('preserves existing notes when saving state', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes: 'Existing notes here',
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      let savedNotes = '';
      mockDb.set.mockImplementation((data: { notes?: string }) => {
        savedNotes = data.notes || '';
        return mockDb;
      });

      await service.saveChecklistState('project-1', 'user-1', {
        completedItemIds: ['usps-forward-project-1'],
        itemNotes: {},
      });

      expect(savedNotes).toContain('Existing notes here');
      expect(savedNotes).toContain('ADDRESS_CHANGE_STATE');
    });

    it('updates existing state in notes', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes: '[ADDRESS_CHANGE_STATE:{"completedItemIds":[],"itemNotes":{}}]',
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);
      let savedNotes = '';
      mockDb.set.mockImplementation((data: { notes?: string }) => {
        savedNotes = data.notes || '';
        return mockDb;
      });

      await service.saveChecklistState('project-1', 'user-1', {
        completedItemIds: ['usps-forward-project-1', 'dmv-license-project-1'],
        itemNotes: { 'usps-forward-project-1': 'Done!' },
      });

      expect(savedNotes).toContain('usps-forward-project-1');
      expect(savedNotes).toContain('dmv-license-project-1');
      // Should not have duplicate state markers
      expect((savedNotes.match(/ADDRESS_CHANGE_STATE/g) || []).length).toBe(1);
    });

    it('returns false for non-existent project', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      const success = await service.saveChecklistState('project-1', 'user-1', {
        completedItemIds: [],
        itemNotes: {},
      });

      expect(success).toBe(false);
    });
  });

  describe('applyChecklistState', () => {
    it('applies saved state to checklist items', async () => {
      const savedState = {
        completedItemIds: ['usps-forward-project-1', 'dmv-license-project-1'],
        itemNotes: { 'usps-forward-project-1': 'Completed on Jan 15' },
      };

      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes: `[ADDRESS_CHANGE_STATE:${JSON.stringify(savedState)}]`,
        fromLocation: null,
        toLocation: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const checklist = await service.generateChecklist('project-1', 'user-1');
      const appliedChecklist = await service.applyChecklistState(checklist, 'user-1');

      const uspsItem = appliedChecklist.items.find((i) => i.id === 'usps-forward-project-1');
      expect(uspsItem?.isCompleted).toBe(true);
      expect(uspsItem?.notes).toBe('Completed on Jan 15');

      const dmvItem = appliedChecklist.items.find((i) => i.id === 'dmv-license-project-1');
      expect(dmvItem?.isCompleted).toBe(true);
    });

    it('updates progress after applying state', async () => {
      const savedState = {
        completedItemIds: ['usps-forward-project-1', 'dmv-license-project-1'],
        itemNotes: {},
      };

      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes: `[ADDRESS_CHANGE_STATE:${JSON.stringify(savedState)}]`,
        fromLocation: null,
        toLocation: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const checklist = await service.generateChecklist('project-1', 'user-1');
      expect(checklist.completedCount).toBe(0);

      const appliedChecklist = await service.applyChecklistState(checklist, 'user-1');
      expect(appliedChecklist.completedCount).toBe(2);
      expect(appliedChecklist.progress).toBeGreaterThan(0);
    });

    it('returns unchanged checklist when no state exists', async () => {
      const mockProject = {
        id: 'project-1',
        userId: 'user-1',
        name: 'My Move',
        notes: null,
        fromLocation: null,
        toLocation: null,
      };

      mockDb.query.movingProjects.findFirst.mockResolvedValue(mockProject);

      const checklist = await service.generateChecklist('project-1', 'user-1');
      const appliedChecklist = await service.applyChecklistState(checklist, 'user-1');

      expect(appliedChecklist.completedCount).toBe(checklist.completedCount);
      expect(appliedChecklist.progress).toBe(checklist.progress);
    });
  });

  describe('static helpers', () => {
    it('getTypeLabels returns all type labels', () => {
      const labels = AddressChangeChecklistService.getTypeLabels();

      expect(labels.usps).toBe('USPS Mail Forwarding');
      expect(labels.dmv).toBe('DMV & Vehicle Registration');
      expect(labels.voter).toBe('Voter Registration');
      expect(labels.bank).toBe('Financial Institutions');
      expect(labels.insurance).toBe('Insurance');
      expect(labels.utility).toBe('Utilities & Services');
      expect(labels.employer).toBe('Employer & Benefits');
      expect(labels.custom).toBe('Other Updates');
    });

    it('getTypeOrder returns correct order', () => {
      const order = AddressChangeChecklistService.getTypeOrder();

      expect(order).toEqual([
        'usps',
        'dmv',
        'voter',
        'insurance',
        'utility',
        'bank',
        'employer',
        'custom',
      ]);
    });
  });
});

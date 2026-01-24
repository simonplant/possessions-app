import { PackingPlanService, PACK_PRIORITY_LABELS } from '../../packing-plan';

// Mock jsPDF
const mockAddPage = jest.fn();
const mockText = jest.fn();
const mockSetFontSize = jest.fn();
const mockSetFont = jest.fn();
const mockSetTextColor = jest.fn();
const mockSetDrawColor = jest.fn();
const mockSetFillColor = jest.fn();
const mockRoundedRect = jest.fn();
const mockAutoTable = jest.fn();
const mockOutput = jest.fn();
const mockGetCurrentPageInfo = jest.fn();

jest.mock('jspdf', () => {
  return {
    jsPDF: jest.fn().mockImplementation(() => ({
      addPage: mockAddPage,
      text: mockText,
      setFontSize: mockSetFontSize,
      setFont: mockSetFont,
      setTextColor: mockSetTextColor,
      setDrawColor: mockSetDrawColor,
      setFillColor: mockSetFillColor,
      roundedRect: mockRoundedRect,
      autoTable: mockAutoTable,
      output: mockOutput,
      getCurrentPageInfo: mockGetCurrentPageInfo,
      lastAutoTable: { finalY: 100 },
      internal: {
        pageSize: {
          getWidth: () => 210,
          getHeight: () => 297,
        },
      },
    })),
  };
});

// Mock jspdf-autotable (just needs to be imported)
jest.mock('jspdf-autotable', () => ({}));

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
    areas: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    items: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  },
};

describe('PackingPlanService', () => {
  let service: PackingPlanService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockOutput.mockReturnValue(new ArrayBuffer(100));
    mockGetCurrentPageInfo.mockReturnValue({ pageNumber: 1 });
    service = new PackingPlanService(mockDb);
  });

  describe('PACK_PRIORITY_LABELS', () => {
    it('has labels for all 5 priorities', () => {
      expect(PACK_PRIORITY_LABELS[1]).toBe('Pack First (rarely used items)');
      expect(PACK_PRIORITY_LABELS[2]).toBe('Pack Early (seasonal/storage items)');
      expect(PACK_PRIORITY_LABELS[3]).toBe('Pack Mid (general items)');
      expect(PACK_PRIORITY_LABELS[4]).toBe('Pack Late (daily use items)');
      expect(PACK_PRIORITY_LABELS[5]).toBe('Pack Last (essentials)');
    });
  });

  describe('generatePackingPlan', () => {
    it('throws error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      await expect(service.generatePackingPlan('project-1')).rejects.toThrow('Project not found');
    });

    it('throws error when project has no source location', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        name: 'House Move',
        fromLocationId: null,
        notes: null,
      });

      await expect(service.generatePackingPlan('project-1')).rejects.toThrow(
        'Project has no source location'
      );
    });

    it('generates packing plan with areas sorted by priority', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        name: 'House Move',
        fromLocationId: 'location-1',
        fromLocation: { name: 'Old House' },
        notes: JSON.stringify({
          packingPlan: {
            areaPriorities: { 'area-1': 5, 'area-2': 1 },
            completedAreas: [],
            lastUpdated: new Date().toISOString(),
          },
        }),
      });

      mockDb.query.areas.findMany.mockResolvedValue([
        { id: 'area-1', name: 'Kitchen', type: 'room', floor: '1st Floor' },
        { id: 'area-2', name: 'Garage', type: 'room', floor: 'Ground' },
      ]);

      // Mock item counts
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 10 }]);

      const plan = await service.generatePackingPlan('project-1');

      expect(plan.projectName).toBe('House Move');
      expect(plan.locationName).toBe('Old House');
      expect(plan.areas.length).toBe(2);
      // Garage (priority 1) should be first, Kitchen (priority 5) should be last
      expect(plan.areas[0].name).toBe('Garage');
      expect(plan.areas[0].packPriority).toBe(1);
      expect(plan.areas[1].name).toBe('Kitchen');
      expect(plan.areas[1].packPriority).toBe(5);
    });

    it('uses default priority 3 when not set', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        name: 'House Move',
        fromLocationId: 'location-1',
        fromLocation: { name: 'Old House' },
        notes: null, // No packing state
      });

      mockDb.query.areas.findMany.mockResolvedValue([
        { id: 'area-1', name: 'Living Room', type: 'room', floor: null },
      ]);

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 5 }]);

      const plan = await service.generatePackingPlan('project-1');

      expect(plan.areas[0].packPriority).toBe(3);
    });

    it('calculates estimated boxes correctly', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        name: 'House Move',
        fromLocationId: 'location-1',
        fromLocation: { name: 'Old House' },
        notes: null,
      });

      mockDb.query.areas.findMany.mockResolvedValue([
        { id: 'area-1', name: 'Bedroom', type: 'room', floor: null },
      ]);

      // 25 items / 5 per box = 5 boxes
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 25 }]);

      const plan = await service.generatePackingPlan('project-1');

      expect(plan.areas[0].estimatedBoxes).toBe(5);
    });

    it('returns minimum 1 box even for 0 items', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        name: 'House Move',
        fromLocationId: 'location-1',
        fromLocation: { name: 'Old House' },
        notes: null,
      });

      mockDb.query.areas.findMany.mockResolvedValue([
        { id: 'area-1', name: 'Empty Room', type: 'room', floor: null },
      ]);

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 0 }]);

      const plan = await service.generatePackingPlan('project-1');

      expect(plan.areas[0].estimatedBoxes).toBe(1);
    });

    it('calculates progress percentage correctly', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        name: 'House Move',
        fromLocationId: 'location-1',
        fromLocation: { name: 'Old House' },
        notes: null,
      });

      mockDb.query.areas.findMany.mockResolvedValue([
        { id: 'area-1', name: 'Bedroom', type: 'room', floor: null },
      ]);

      // First call: total items = 10, Second call: packed = 3
      let callCount = 0;
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockImplementation(() => {
        callCount++;
        if (callCount === 1) return Promise.resolve([{ count: 10 }]); // Total items
        if (callCount === 2) return Promise.resolve([{ count: 3 }]); // Packed items
        return Promise.resolve([{ count: 0 }]); // Container count
      });

      const plan = await service.generatePackingPlan('project-1');

      expect(plan.areas[0].progressPercent).toBe(30);
      expect(plan.overallProgress).toBe(30);
    });
  });

  describe('setAreaPriority', () => {
    it('throws error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      await expect(service.setAreaPriority('project-1', 'area-1', 2)).rejects.toThrow(
        'Project not found'
      );
    });

    it('updates priority in project notes', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        notes: null,
      });
      mockDb.update.mockReturnThis();
      mockDb.set.mockReturnThis();
      mockDb.where.mockResolvedValue([{ id: 'project-1' }]);

      await service.setAreaPriority('project-1', 'area-1', 2);

      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          notes: expect.stringContaining('"area-1":2'),
          updatedAt: expect.any(Date),
        })
      );
    });
  });

  describe('markAreaComplete', () => {
    it('adds area to completed list', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        notes: JSON.stringify({
          packingPlan: {
            areaPriorities: {},
            completedAreas: [],
            lastUpdated: new Date().toISOString(),
          },
        }),
      });
      mockDb.update.mockReturnThis();
      mockDb.set.mockReturnThis();
      mockDb.where.mockResolvedValue([{ id: 'project-1' }]);

      await service.markAreaComplete('project-1', 'area-1');

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          notes: expect.stringContaining('"area-1"'),
        })
      );
    });

    it('does not add duplicate area to completed list', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        notes: JSON.stringify({
          packingPlan: {
            areaPriorities: {},
            completedAreas: ['area-1'],
            lastUpdated: new Date().toISOString(),
          },
        }),
      });
      mockDb.update.mockReturnThis();
      mockDb.set.mockReturnThis();
      mockDb.where.mockResolvedValue([{ id: 'project-1' }]);

      await service.markAreaComplete('project-1', 'area-1');

      // Verify the completed areas array still has just one entry
      const setCall = mockDb.set.mock.calls[0][0];
      const savedNotes = JSON.parse(setCall.notes);
      expect(savedNotes.packingPlan.completedAreas).toEqual(['area-1']);
    });
  });

  describe('markAreaIncomplete', () => {
    it('removes area from completed list', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        notes: JSON.stringify({
          packingPlan: {
            areaPriorities: {},
            completedAreas: ['area-1', 'area-2'],
            lastUpdated: new Date().toISOString(),
          },
        }),
      });
      mockDb.update.mockReturnThis();
      mockDb.set.mockReturnThis();
      mockDb.where.mockResolvedValue([{ id: 'project-1' }]);

      await service.markAreaIncomplete('project-1', 'area-1');

      const setCall = mockDb.set.mock.calls[0][0];
      const savedNotes = JSON.parse(setCall.notes);
      expect(savedNotes.packingPlan.completedAreas).toEqual(['area-2']);
    });
  });

  describe('getPackingProgress', () => {
    it('returns progress statistics', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        name: 'House Move',
        fromLocationId: 'location-1',
        fromLocation: { name: 'Old House' },
        notes: JSON.stringify({
          packingPlan: {
            areaPriorities: {},
            completedAreas: ['area-1'],
            lastUpdated: new Date().toISOString(),
          },
        }),
      });

      mockDb.query.areas.findMany.mockResolvedValue([
        { id: 'area-1', name: 'Kitchen', type: 'room', floor: null },
        { id: 'area-2', name: 'Bedroom', type: 'room', floor: null },
      ]);

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 10 }]);

      const progress = await service.getPackingProgress('project-1');

      expect(progress.areasComplete).toBe(1);
      expect(progress.totalAreas).toBe(2);
    });
  });

  describe('generateChecklist', () => {
    it('throws error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      await expect(service.generateChecklist('project-1')).rejects.toThrow(
        'Project not found or has no source location'
      );
    });

    it('generates checklist sorted by priority', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        fromLocationId: 'location-1',
        fromLocation: { name: 'Old House' },
        notes: JSON.stringify({
          packingPlan: {
            areaPriorities: { 'area-1': 5, 'area-2': 1 },
            completedAreas: ['area-2'],
            lastUpdated: new Date().toISOString(),
          },
        }),
      });

      mockDb.query.areas.findMany.mockResolvedValue([
        { id: 'area-1', name: 'Kitchen', type: 'room', floor: null },
        { id: 'area-2', name: 'Storage', type: 'room', floor: null },
      ]);

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Blender',
          category: 'Kitchen',
          state: 'ACTIVE',
          currentContainer: null,
        },
        {
          id: 'item-2',
          name: 'Toaster',
          category: 'Kitchen',
          state: 'PACKED',
          currentContainer: { name: 'Box 1' },
        },
      ]);

      const checklist = await service.generateChecklist('project-1');

      // Storage (priority 1) should be first
      expect(checklist[0].areaName).toBe('Storage');
      expect(checklist[0].packPriority).toBe(1);
      expect(checklist[0].isComplete).toBe(true);
      // Kitchen (priority 5) should be last
      expect(checklist[1].areaName).toBe('Kitchen');
      expect(checklist[1].packPriority).toBe(5);
    });

    it('includes item packing status', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        fromLocationId: 'location-1',
        fromLocation: { name: 'Old House' },
        notes: null,
      });

      mockDb.query.areas.findMany.mockResolvedValue([
        { id: 'area-1', name: 'Kitchen', type: 'room', floor: null },
      ]);

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Blender',
          category: 'Kitchen',
          state: 'ACTIVE',
          currentContainer: null,
        },
        {
          id: 'item-2',
          name: 'Toaster',
          category: 'Kitchen',
          state: 'PACKED',
          currentContainer: { name: 'Box 1' },
        },
      ]);

      const checklist = await service.generateChecklist('project-1');

      const items = checklist[0].items;
      const unpacked = items.find((i) => i.name === 'Blender');
      const packed = items.find((i) => i.name === 'Toaster');

      expect(unpacked?.isPacked).toBe(false);
      expect(unpacked?.containerName).toBeNull();
      expect(packed?.isPacked).toBe(true);
      expect(packed?.containerName).toBe('Box 1');
    });
  });

  describe('estimateContainersForArea', () => {
    it('throws error when area not found', async () => {
      mockDb.query.areas.findFirst.mockResolvedValue(null);

      await expect(service.estimateContainersForArea('area-1')).rejects.toThrow('Area not found');
    });

    it('estimates boxes with 30/40/30 distribution', async () => {
      mockDb.query.areas.findFirst.mockResolvedValue({
        id: 'area-1',
        name: 'Kitchen',
      });

      // 50 items / 5 = 10 boxes total
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 50 }]);

      const estimate = await service.estimateContainersForArea('area-1');

      expect(estimate.itemCount).toBe(50);
      expect(estimate.estimatedBoxes.small).toBe(3); // 30% of 10
      expect(estimate.estimatedBoxes.medium).toBe(4); // 40% of 10
      expect(estimate.estimatedBoxes.large).toBe(3); // 30% of 10
    });

    it('returns minimum 1 box for empty area', async () => {
      mockDb.query.areas.findFirst.mockResolvedValue({
        id: 'area-1',
        name: 'Empty Room',
      });

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 0 }]);

      const estimate = await service.estimateContainersForArea('area-1');

      expect(estimate.estimatedBoxes.total).toBeGreaterThanOrEqual(1);
    });
  });

  describe('generatePDFChecklist', () => {
    it('generates PDF buffer', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        name: 'House Move',
        fromLocationId: 'location-1',
        fromLocation: { name: 'Old House' },
        notes: null,
      });

      mockDb.query.areas.findMany.mockResolvedValue([
        { id: 'area-1', name: 'Kitchen', type: 'room', floor: null },
      ]);

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Blender',
          category: 'Kitchen',
          state: 'ACTIVE',
          currentContainer: null,
        },
      ]);

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 1 }]);

      const pdf = await service.generatePDFChecklist('project-1');

      expect(pdf).toBeInstanceOf(ArrayBuffer);
      expect(pdf.byteLength).toBeGreaterThan(0);
    });

    it('calls autoTable for room items', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        name: 'House Move',
        fromLocationId: 'location-1',
        fromLocation: { name: 'Old House' },
        notes: null,
      });

      mockDb.query.areas.findMany.mockResolvedValue([
        { id: 'area-1', name: 'Kitchen', type: 'room', floor: null },
      ]);

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Blender',
          category: 'Kitchen',
          state: 'ACTIVE',
          currentContainer: null,
        },
      ]);

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 1 }]);

      await service.generatePDFChecklist('project-1');

      expect(mockAutoTable).toHaveBeenCalled();
    });
  });
});

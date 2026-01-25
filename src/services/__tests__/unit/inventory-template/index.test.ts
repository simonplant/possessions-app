import {
  InventoryTemplateService,
  COHORT_TEMPLATE_DATA,
} from '@/services/inventory-template';
import { InventoryCohort, COHORT_DISPLAY_NAMES, COHORT_DESCRIPTIONS } from '@/db/schema';

// Mock database
const mockDb = {
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnValue([]),
  insert: jest.fn().mockReturnThis(),
  values: jest.fn().mockResolvedValue(undefined),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
};

describe('InventoryTemplateService', () => {
  let service: InventoryTemplateService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new InventoryTemplateService(mockDb as unknown as ConstructorParameters<typeof InventoryTemplateService>[0]);
  });

  describe('COHORT_TEMPLATE_DATA', () => {
    it('should have exactly 5 cohorts defined', () => {
      const cohorts = Object.keys(COHORT_TEMPLATE_DATA);
      expect(cohorts).toHaveLength(5);
      expect(cohorts).toContain('collegeStudent');
      expect(cohorts).toContain('firstApartment');
      expect(cohorts).toContain('movingInTogether');
      expect(cohorts).toContain('familyHome');
      expect(cohorts).toContain('downsizing');
    });

    it('should have at least 20 items in each cohort', () => {
      for (const [, items] of Object.entries(COHORT_TEMPLATE_DATA)) {
        expect(items.length).toBeGreaterThanOrEqual(20);
        expect(items.length).toBeLessThanOrEqual(50);
      }
    });

    it('should have collegeStudent cohort with 25 items', () => {
      expect(COHORT_TEMPLATE_DATA.collegeStudent.length).toBe(25);
    });

    it('should have firstApartment cohort with 35 items', () => {
      expect(COHORT_TEMPLATE_DATA.firstApartment.length).toBe(35);
    });

    it('should have movingInTogether cohort with 40 items', () => {
      expect(COHORT_TEMPLATE_DATA.movingInTogether.length).toBe(40);
    });

    it('should have familyHome cohort with 50 items', () => {
      expect(COHORT_TEMPLATE_DATA.familyHome.length).toBe(50);
    });

    it('should have downsizing cohort with 30 items', () => {
      expect(COHORT_TEMPLATE_DATA.downsizing.length).toBe(30);
    });

    it('should have valid item structure for all items', () => {
      for (const [, items] of Object.entries(COHORT_TEMPLATE_DATA)) {
        for (const item of items) {
          expect(item.name).toBeTruthy();
          expect(item.category).toBeTruthy();
          expect(typeof item.suggestedValueLow).toBe('number');
          expect(typeof item.suggestedValueHigh).toBe('number');
          expect(item.suggestedValueLow).toBeLessThanOrEqual(item.suggestedValueHigh);
        }
      }
    });

    it('should have valid priority values for items with priority', () => {
      const validPriorities = ['essential', 'recommended', 'optional'];
      for (const items of Object.values(COHORT_TEMPLATE_DATA)) {
        for (const item of items) {
          if (item.priority) {
            expect(validPriorities).toContain(item.priority);
          }
        }
      }
    });
  });

  describe('getTemplateSummaries', () => {
    it('should return summaries for all 5 cohorts', () => {
      const summaries = service.getTemplateSummaries();
      expect(summaries).toHaveLength(5);
    });

    it('should include correct display names', () => {
      const summaries = service.getTemplateSummaries();
      for (const summary of summaries) {
        expect(summary.name).toBe(COHORT_DISPLAY_NAMES[summary.cohort]);
      }
    });

    it('should include correct descriptions', () => {
      const summaries = service.getTemplateSummaries();
      for (const summary of summaries) {
        expect(summary.description).toBe(COHORT_DESCRIPTIONS[summary.cohort]);
      }
    });

    it('should include item counts matching template data', () => {
      const summaries = service.getTemplateSummaries();
      for (const summary of summaries) {
        expect(summary.itemCount).toBe(COHORT_TEMPLATE_DATA[summary.cohort].length);
      }
    });

    it('should have firstApartment as featured', () => {
      const summaries = service.getTemplateSummaries();
      const firstApartment = summaries.find((s) => s.cohort === 'firstApartment');
      expect(firstApartment?.isFeatured).toBe(true);
    });

    it('should include categories for each cohort', () => {
      const summaries = service.getTemplateSummaries();
      for (const summary of summaries) {
        expect(summary.categories.length).toBeGreaterThan(0);
        expect(summary.categoryCount).toBe(summary.categories.length);
      }
    });

    it('should include total value range for each cohort', () => {
      const summaries = service.getTemplateSummaries();
      for (const summary of summaries) {
        expect(summary.totalValueLow).toBeGreaterThanOrEqual(0);
        expect(summary.totalValueHigh).toBeGreaterThan(0);
        expect(summary.totalValueLow).toBeLessThanOrEqual(summary.totalValueHigh);
      }
    });
  });

  describe('getTemplateByCohost', () => {
    it('should return full template for valid cohort', () => {
      const template = service.getTemplateByCohost('collegeStudent');
      expect(template).not.toBeNull();
      expect(template?.cohort).toBe('collegeStudent');
      expect(template?.items).toHaveLength(25);
    });

    it('should include itemsByCategory grouping', () => {
      const template = service.getTemplateByCohost('firstApartment');
      expect(template?.itemsByCategory).toBeDefined();
      const totalItems = Object.values(template!.itemsByCategory).flat().length;
      expect(totalItems).toBe(template?.itemCount);
    });

    it('should return null for invalid cohort', () => {
      const template = service.getTemplateByCohost('invalidCohort' as InventoryCohort);
      expect(template).toBeNull();
    });
  });

  describe('getTemplateItems', () => {
    it('should return all items for a cohort', () => {
      const items = service.getTemplateItems('collegeStudent');
      expect(items).toHaveLength(25);
    });

    it('should filter items by category', () => {
      const items = service.getTemplateItems('collegeStudent', 'Electronics');
      expect(items.length).toBeGreaterThan(0);
      expect(items.every((i) => i.category === 'Electronics')).toBe(true);
    });

    it('should return empty array for invalid cohort', () => {
      const items = service.getTemplateItems('invalidCohort' as InventoryCohort);
      expect(items).toHaveLength(0);
    });

    it('should return empty array for non-existent category', () => {
      const items = service.getTemplateItems('collegeStudent', 'NonExistentCategory');
      expect(items).toHaveLength(0);
    });
  });

  describe('getTemplateItemsByPriority', () => {
    it('should group items by priority', () => {
      const byPriority = service.getTemplateItemsByPriority('collegeStudent');
      expect(byPriority).toHaveProperty('essential');
      expect(byPriority).toHaveProperty('recommended');
      expect(byPriority).toHaveProperty('optional');
    });

    it('should have essential items', () => {
      const byPriority = service.getTemplateItemsByPriority('collegeStudent');
      expect(byPriority.essential.length).toBeGreaterThan(0);
      expect(byPriority.essential.every((i) => i.priority === 'essential')).toBe(true);
    });

    it('should have recommended items', () => {
      const byPriority = service.getTemplateItemsByPriority('collegeStudent');
      expect(byPriority.recommended.length).toBeGreaterThan(0);
      expect(byPriority.recommended.every((i) => i.priority === 'recommended')).toBe(true);
    });

    it('should include items without priority in optional', () => {
      const byPriority = service.getTemplateItemsByPriority('collegeStudent');
      // Total should equal all items
      const total = byPriority.essential.length + byPriority.recommended.length + byPriority.optional.length;
      expect(total).toBe(25);
    });

    it('should return empty groups for invalid cohort', () => {
      const byPriority = service.getTemplateItemsByPriority('invalidCohort' as InventoryCohort);
      expect(byPriority.essential).toHaveLength(0);
      expect(byPriority.recommended).toHaveLength(0);
      expect(byPriority.optional).toHaveLength(0);
    });
  });

  describe('searchTemplates', () => {
    it('should find items by name', () => {
      const results = service.searchTemplates('laptop');
      expect(results.length).toBeGreaterThan(0);
      expect(results.some((r) => r.item.name.toLowerCase().includes('laptop'))).toBe(true);
    });

    it('should find items by category', () => {
      const results = service.searchTemplates('electronics');
      expect(results.length).toBeGreaterThan(0);
    });

    it('should find items by description', () => {
      const results = service.searchTemplates('deeds'); // From downsizing Important Documents
      expect(results.length).toBeGreaterThan(0);
    });

    it('should be case-insensitive', () => {
      const resultsLower = service.searchTemplates('laptop');
      const resultsUpper = service.searchTemplates('LAPTOP');
      expect(resultsLower.length).toBe(resultsUpper.length);
    });

    it('should return empty array for no matches', () => {
      const results = service.searchTemplates('xyznonexistent123');
      expect(results).toHaveLength(0);
    });

    it('should include cohort in results', () => {
      const results = service.searchTemplates('laptop');
      for (const result of results) {
        expect(result.cohort).toBeDefined();
        expect(result.item).toBeDefined();
      }
    });
  });

  describe('isValidCohort', () => {
    it('should return true for valid cohorts', () => {
      expect(service.isValidCohort('collegeStudent')).toBe(true);
      expect(service.isValidCohort('firstApartment')).toBe(true);
      expect(service.isValidCohort('movingInTogether')).toBe(true);
      expect(service.isValidCohort('familyHome')).toBe(true);
      expect(service.isValidCohort('downsizing')).toBe(true);
    });

    it('should return false for invalid cohorts', () => {
      expect(service.isValidCohort('invalid')).toBe(false);
      expect(service.isValidCohort('')).toBe(false);
      expect(service.isValidCohort('CollegeStudent')).toBe(false); // Case sensitive
    });
  });

  describe('getEstimatedTotalValue', () => {
    it('should return positive value for valid cohort', () => {
      const value = service.getEstimatedTotalValue('collegeStudent');
      expect(value).toBeGreaterThan(0);
    });

    it('should return 0 for invalid cohort', () => {
      const value = service.getEstimatedTotalValue('invalid' as InventoryCohort);
      expect(value).toBe(0);
    });

    it('should calculate midpoint of value ranges', () => {
      const value = service.getEstimatedTotalValue('collegeStudent');
      const summary = service.getTemplateSummaries().find((s) => s.cohort === 'collegeStudent');
      // Value should be between low and high
      expect(value).toBeGreaterThanOrEqual(summary!.totalValueLow);
      expect(value).toBeLessThanOrEqual(summary!.totalValueHigh);
    });
  });

  describe('getTemplateStats', () => {
    it('should return correct total cohorts', () => {
      const stats = service.getTemplateStats();
      expect(stats.totalCohorts).toBe(5);
    });

    it('should return correct total items', () => {
      const stats = service.getTemplateStats();
      // 25 + 35 + 40 + 50 + 30 = 180
      expect(stats.totalItems).toBe(180);
    });

    it('should return correct average items per cohort', () => {
      const stats = service.getTemplateStats();
      expect(stats.avgItemsPerCohort).toBe(36); // 180 / 5 = 36
    });

    it('should return item count by cohort', () => {
      const stats = service.getTemplateStats();
      expect(stats.itemCountByCohort.collegeStudent).toBe(25);
      expect(stats.itemCountByCohort.firstApartment).toBe(35);
      expect(stats.itemCountByCohort.movingInTogether).toBe(40);
      expect(stats.itemCountByCohort.familyHome).toBe(50);
      expect(stats.itemCountByCohort.downsizing).toBe(30);
    });
  });

  describe('trackTemplateUsage', () => {
    it('should track usage for new template', async () => {
      mockDb.limit.mockReturnValueOnce([]);
      await service.trackTemplateUsage('collegeStudent');
      expect(mockDb.insert).toHaveBeenCalled();
    });

    it('should increment usage for existing template', async () => {
      mockDb.limit.mockReturnValueOnce([{ id: 'existing-id', cohort: 'collegeStudent', usageCount: 1 }]);
      await service.trackTemplateUsage('collegeStudent');
      expect(mockDb.update).toHaveBeenCalled();
    });
  });

  describe('getTemplateUsageStats', () => {
    it('should return stats for all cohorts', async () => {
      mockDb.where.mockReturnValueOnce([
        { cohort: 'collegeStudent', usageCount: 5 },
        { cohort: 'firstApartment', usageCount: 10 },
      ]);
      const stats = await service.getTemplateUsageStats();
      expect(stats).toHaveLength(5);
    });

    it('should include 0 usage for cohorts not in database', async () => {
      mockDb.where.mockReturnValueOnce([]);
      const stats = await service.getTemplateUsageStats();
      expect(stats.every((s) => s.usageCount === 0)).toBe(true);
    });
  });

  describe('cohort categories coverage', () => {
    it('collegeStudent should have expected categories', () => {
      const template = service.getTemplateByCohost('collegeStudent');
      expect(template?.categories).toContain('Electronics');
      expect(template?.categories).toContain('Bedroom');
      expect(template?.categories).toContain('Kitchen');
    });

    it('firstApartment should have expected categories', () => {
      const template = service.getTemplateByCohost('firstApartment');
      expect(template?.categories).toContain('Living Room');
      expect(template?.categories).toContain('Bedroom');
      expect(template?.categories).toContain('Kitchen');
      expect(template?.categories).toContain('Office');
    });

    it('movingInTogether should have expected categories', () => {
      const template = service.getTemplateByCohost('movingInTogether');
      expect(template?.categories).toContain('Kitchen');
      expect(template?.categories).toContain('Living Room');
      expect(template?.categories).toContain('Bedroom');
      expect(template?.categories).toContain('Shared');
    });

    it('familyHome should have expected categories', () => {
      const template = service.getTemplateByCohost('familyHome');
      expect(template?.categories).toContain('Kids');
      expect(template?.categories).toContain('Kitchen');
      expect(template?.categories).toContain('Yard');
      expect(template?.categories).toContain('Safety');
      expect(template?.categories).toContain('Storage');
    });

    it('downsizing should have expected categories', () => {
      const template = service.getTemplateByCohost('downsizing');
      expect(template?.categories).toContain('Valuables');
      expect(template?.categories).toContain('Documents');
      expect(template?.categories).toContain('Sentimental');
      expect(template?.categories).toContain('Practical');
    });
  });

  describe('value ranges are reasonable', () => {
    it('electronics should have high value ranges', () => {
      const items = service.getTemplateItems('collegeStudent', 'Electronics');
      const laptop = items.find((i) => i.name === 'Laptop');
      expect(laptop?.suggestedValueLow).toBeGreaterThanOrEqual(600);
      expect(laptop?.suggestedValueHigh).toBeGreaterThanOrEqual(2000);
    });

    it('valuables in downsizing should have high value ranges', () => {
      const items = service.getTemplateItems('downsizing', 'Valuables');
      const jewelry = items.find((i) => i.name === 'Jewelry Collection');
      expect(jewelry?.suggestedValueLow).toBeGreaterThanOrEqual(500);
      expect(jewelry?.suggestedValueHigh).toBeGreaterThanOrEqual(10000);
    });

    it('documents in downsizing should have $0 value (priceless)', () => {
      const items = service.getTemplateItems('downsizing', 'Documents');
      const docs = items.find((i) => i.name === 'Important Documents');
      expect(docs?.suggestedValueLow).toBe(0);
      expect(docs?.suggestedValueHigh).toBe(0);
    });
  });
});

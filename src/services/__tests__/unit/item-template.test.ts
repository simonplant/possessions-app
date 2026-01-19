import {
  ItemTemplateService,
  ITEM_TEMPLATES,
  type ItemTemplate,
} from '@/services/item-template';
import { CATEGORY_TAXONOMY } from '@/services/categorization';

// Mock database
const mockDb = {} as ConstructorParameters<typeof ItemTemplateService>[0];

describe('ItemTemplateService', () => {
  let service: ItemTemplateService;

  beforeEach(() => {
    service = new ItemTemplateService(mockDb);
  });

  describe('ITEM_TEMPLATES', () => {
    it('should have at least 50 templates', () => {
      expect(ITEM_TEMPLATES.length).toBeGreaterThanOrEqual(50);
    });

    it('should have unique IDs for all templates', () => {
      const ids = ITEM_TEMPLATES.map((t) => t.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });

    it('should have valid categories for all templates', () => {
      for (const template of ITEM_TEMPLATES) {
        expect(CATEGORY_TAXONOMY[template.category]).toBeDefined();
      }
    });

    it('should have required fields for all templates', () => {
      for (const template of ITEM_TEMPLATES) {
        expect(template.id).toBeTruthy();
        expect(template.name).toBeTruthy();
        expect(template.category).toBeTruthy();
        expect(template.valueRange).toBeDefined();
        expect(template.valueRange.low).toBeLessThan(template.valueRange.typical);
        expect(template.valueRange.typical).toBeLessThan(template.valueRange.high);
        expect(template.commonLocations.length).toBeGreaterThan(0);
        expect(template.keywords.length).toBeGreaterThan(0);
      }
    });
  });

  describe('getTemplates', () => {
    it('should return all templates when no category is specified', () => {
      const templates = service.getTemplates();
      expect(templates.length).toBe(ITEM_TEMPLATES.length);
    });

    it('should filter by category when specified', () => {
      const electronics = service.getTemplates('ELECTRONICS');
      expect(electronics.length).toBeGreaterThan(0);
      expect(electronics.every((t) => t.category === 'ELECTRONICS')).toBe(true);
    });

    it('should return empty array for non-existent category', () => {
      const templates = service.getTemplates('NONEXISTENT' as keyof typeof CATEGORY_TAXONOMY);
      expect(templates.length).toBe(0);
    });
  });

  describe('getTemplateById', () => {
    it('should return template by ID', () => {
      const template = service.getTemplateById('laptop');
      expect(template).toBeDefined();
      expect(template?.name).toBe('Laptop Computer');
    });

    it('should return undefined for non-existent ID', () => {
      const template = service.getTemplateById('nonexistent');
      expect(template).toBeUndefined();
    });
  });

  describe('getTemplatesByCategory', () => {
    it('should return templates grouped by category name', () => {
      const grouped = service.getTemplatesByCategory();

      // Should have categories as keys
      expect(Object.keys(grouped).length).toBeGreaterThan(0);

      // Each key should be a category display name
      for (const key of Object.keys(grouped)) {
        expect(Object.values(CATEGORY_TAXONOMY)).toContain(key);
      }

      // Total count should match
      const totalCount = Object.values(grouped).reduce((sum, arr) => sum + arr.length, 0);
      expect(totalCount).toBe(ITEM_TEMPLATES.length);
    });
  });

  describe('searchTemplates', () => {
    it('should find templates by name', () => {
      const results = service.searchTemplates('laptop');
      expect(results.length).toBeGreaterThan(0);
      expect(results.some((t) => t.id === 'laptop')).toBe(true);
    });

    it('should find templates by keyword', () => {
      const results = service.searchTemplates('macbook');
      expect(results.length).toBeGreaterThan(0);
      expect(results.some((t) => t.keywords.includes('macbook'))).toBe(true);
    });

    it('should find templates by subcategory', () => {
      const results = service.searchTemplates('Television');
      expect(results.length).toBeGreaterThan(0);
    });

    it('should be case insensitive', () => {
      const lower = service.searchTemplates('laptop');
      const upper = service.searchTemplates('LAPTOP');
      expect(lower.length).toBe(upper.length);
    });

    it('should return empty array for no matches', () => {
      const results = service.searchTemplates('xyznonexistent123');
      expect(results.length).toBe(0);
    });
  });

  describe('findMatchingTemplates', () => {
    it('should find matches based on item name', () => {
      const matches = service.findMatchingTemplates('Samsung TV');
      expect(matches.length).toBeGreaterThan(0);
      expect(matches[0].confidence).toBeGreaterThan(0);
    });

    it('should return matches sorted by confidence', () => {
      const matches = service.findMatchingTemplates('flat screen television');
      expect(matches.length).toBeGreaterThan(0);

      // Check sorted order
      for (let i = 1; i < matches.length; i++) {
        expect(matches[i - 1].confidence).toBeGreaterThanOrEqual(matches[i].confidence);
      }
    });

    it('should include matched keywords in result', () => {
      const matches = service.findMatchingTemplates('Dell laptop');
      const laptopMatch = matches.find((m) => m.template.id === 'laptop');
      expect(laptopMatch).toBeDefined();
      expect(laptopMatch?.matchedKeywords.length).toBeGreaterThan(0);
    });

    it('should boost confidence for category match', () => {
      const withCategory = service.findMatchingTemplates('Laptop', 'Electronics');
      const withoutCategory = service.findMatchingTemplates('Laptop');

      const matchWithCategory = withCategory.find((m) => m.template.id === 'laptop');
      const matchWithoutCategory = withoutCategory.find((m) => m.template.id === 'laptop');

      expect(matchWithCategory?.confidence).toBeGreaterThan(matchWithoutCategory?.confidence || 0);
    });

    it('should cap confidence at 1.0', () => {
      const matches = service.findMatchingTemplates('laptop notebook macbook dell', 'Electronics', [
        'SSD',
        'Touchscreen',
      ]);
      for (const match of matches) {
        expect(match.confidence).toBeLessThanOrEqual(1);
      }
    });
  });

  describe('getTemplateDefaults', () => {
    it('should return default values from template', () => {
      const template = service.getTemplateById('laptop') as ItemTemplate;
      const defaults = service.getTemplateDefaults(template);

      expect(defaults.name).toBe('Laptop Computer');
      expect(defaults.category).toBe('Electronics');
      expect(defaults.subCategory).toBe('Computer');
      expect(defaults.value).toBe(template.valueRange.typical);
      expect(defaults.condition).toBe(template.defaultCondition);
    });

    it('should adjust value based on price multiplier', () => {
      const template = service.getTemplateById('laptop') as ItemTemplate;

      const defaults1x = service.getTemplateDefaults(template, 1.0);
      const defaults2x = service.getTemplateDefaults(template, 2.0);

      expect(defaults2x.value).toBe((defaults1x.value || 0) * 2);
    });

    it('should use typical value when no multiplier', () => {
      const template = service.getTemplateById('tv-flatscreen') as ItemTemplate;
      const defaults = service.getTemplateDefaults(template);

      expect(defaults.value).toBe(template.valueRange.typical);
    });
  });

  describe('getTemplateCounts', () => {
    it('should return counts by category', () => {
      const counts = service.getTemplateCounts();

      // Should have multiple categories
      expect(Object.keys(counts).length).toBeGreaterThan(0);

      // Total should equal template count
      const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
      expect(total).toBe(ITEM_TEMPLATES.length);
    });
  });
});

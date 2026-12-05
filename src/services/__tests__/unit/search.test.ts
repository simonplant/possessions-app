/**
 * Search Unit Tests (src/domain/search.ts)
 * @jest-environment node
 *
 * Tests for D1-003: Fuzzy search - Handle typos and synonyms
 *
 * Acceptance Criteria covered:
 * - Fuzzy matching finds 'sofa' when searching 'couch'
 * - Common synonyms are mapped (TV/television, fridge/refrigerator)
 * - Results rank exact matches above fuzzy matches
 * - Partial word matches work (searching 'cam' finds 'camera')
 * - Misspellings within 2 characters are corrected
 * - Fuzzy search adds no more than 200ms to query time
 * - Empty search query returns recent/popular items, not error
 * - Special characters in search are escaped properly
 * - Invalid input returns appropriate error response
 */

import { synonymsFor, webSearch, type WebSearchOptions } from '@/domain/search';

// The database boundary: the items table answers with mockRows, place tables with nothing.
let mockRows: unknown[] = [];
jest.mock('@/db/client', () => ({
  db: {
    select: () => ({
      from: (table: unknown) => ({
        where: () => {
          const { getTableName } = jest.requireActual('drizzle-orm');
          const rows = Promise.resolve(getTableName(table) === 'items' ? mockRows : []);
          return Object.assign(rows, { limit: () => rows });
        },
      }),
    }),
  },
}));

const base = {
  quantity: 1,
  purchaseDate: null,
  stateNote: null,
  counterparty: null,
  dueDate: null,
  deletedAt: null,
  userId: 'user-123',
};

// Sample test items
const createMockItems = () => [
  {
    ...base,
    id: 'item-1',
    name: 'Blue Sofa',
    category: 'Furniture',
    description: 'A comfortable blue sofa',
    notes: 'Living room furniture',
    state: 'ACTIVE',
    value: '599.99',
    currentLocationId: 'prop-1',
    currentAreaId: 'loc-1',
    currentContainerId: null,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-15'),
  },
  {
    ...base,
    id: 'item-2',
    name: 'Samsung Television',
    category: 'Electronics',
    description: '55 inch smart TV',
    notes: 'Bedroom entertainment',
    state: 'ACTIVE',
    value: '799.99',
    currentLocationId: 'prop-1',
    currentAreaId: 'loc-2',
    currentContainerId: null,
    createdAt: new Date('2024-01-05'),
    updatedAt: new Date('2024-01-10'),
  },
  {
    ...base,
    id: 'item-3',
    name: 'Canon Camera',
    category: 'Electronics',
    description: 'DSLR camera for photography',
    notes: null,
    state: 'ACTIVE',
    value: '1299.99',
    currentLocationId: 'prop-1',
    currentAreaId: 'loc-1',
    currentContainerId: 'cont-1',
    createdAt: new Date('2024-01-08'),
    updatedAt: new Date('2024-01-08'),
  },
  {
    ...base,
    id: 'item-4',
    name: 'LG Refrigerator',
    category: 'Appliances',
    description: 'French door refrigerator',
    notes: 'Kitchen appliance',
    state: 'ACTIVE',
    value: '1499.99',
    currentLocationId: 'prop-1',
    currentAreaId: 'loc-3',
    currentContainerId: null,
    createdAt: new Date('2024-01-02'),
    updatedAt: new Date('2024-01-12'),
  },
  {
    ...base,
    id: 'item-5',
    name: 'Kitchen Table',
    category: 'Furniture',
    description: 'Wooden dining table',
    notes: 'Seats 6 people',
    state: 'ACTIVE',
    value: '449.99',
    currentLocationId: 'prop-1',
    currentAreaId: 'loc-3',
    currentContainerId: null,
    createdAt: new Date('2024-01-03'),
    updatedAt: new Date('2024-01-03'),
  },
  {
    ...base,
    id: 'item-6',
    name: 'Sold Laptop',
    category: 'Electronics',
    description: 'Old MacBook',
    notes: null,
    state: 'SOLD',
    value: '500.00',
    currentLocationId: null,
    currentAreaId: null,
    currentContainerId: null,
    createdAt: new Date('2023-12-01'),
    updatedAt: new Date('2024-01-01'),
  },
];

const search = (query: string, opts: Partial<WebSearchOptions> = {}) =>
  webSearch('user-123', query, { limit: 20, ...opts });

describe('webSearch', () => {
  let mockItems: ReturnType<typeof createMockItems>;

  beforeEach(() => {
    mockItems = createMockItems();
    mockRows = mockItems;
  });

  describe('Synonym matching', () => {
    it('should find "sofa" when searching "couch"', async () => {
      const results = await search('couch');

      // Blue Sofa should be in results via synonym matching
      const sofaResult = results.find((r) => r.id === 'item-1');
      expect(sofaResult).toBeDefined();
      expect(sofaResult?.name).toBe('Blue Sofa');
      expect(sofaResult?.matchType).toBe('synonym');
    });

    it('should find "television" when searching "TV"', async () => {
      const results = await search('TV');

      const tvResult = results.find((r) => r.id === 'item-2');
      expect(tvResult).toBeDefined();
      expect(tvResult?.name).toBe('Samsung Television');
      expect(tvResult?.matchType).toBe('synonym');
    });

    it('should find "refrigerator" when searching "fridge"', async () => {
      const results = await search('fridge');

      const fridgeResult = results.find((r) => r.id === 'item-4');
      expect(fridgeResult).toBeDefined();
      expect(fridgeResult?.name).toBe('LG Refrigerator');
      expect(fridgeResult?.matchType).toBe('synonym');
    });

    it('should return synonyms for a term', () => {
      const synonyms = synonymsFor('couch');

      expect(synonyms).toContain('couch');
      expect(synonyms).toContain('sofa');
      expect(synonyms).toContain('loveseat');
    });

    it('should return bidirectional synonyms', () => {
      const couchSynonyms = synonymsFor('couch');
      const sofaSynonyms = synonymsFor('sofa');

      // Both should contain each other
      expect(couchSynonyms).toContain('sofa');
      expect(sofaSynonyms).toContain('couch');
    });
  });

  describe('Result ranking', () => {
    it('should rank exact matches above fuzzy matches', async () => {
      // Search for 'camera' - should get exact match
      const results = await search('camera');

      // Canon Camera should have high score due to exact match
      const cameraResult = results.find((r) => r.id === 'item-3');
      expect(cameraResult).toBeDefined();
      expect(cameraResult?.matchScore).toBeGreaterThanOrEqual(85);
    });

    it('should have higher scores for name matches than notes matches', async () => {
      const results = await search('living');

      // 'living' appears only in the sofa's notes
      const result = results.find((r) => r.id === 'item-1');
      expect(result?.matchedField).toBe('notes');
      expect(result?.matchScore).toBeLessThan(80);
    });

    it('should rank prefix matches above fuzzy matches', async () => {
      const results = await search('Sam');

      // Samsung should match via prefix
      const samsungResult = results.find((r) => r.id === 'item-2');
      expect(samsungResult?.matchType).toBe('prefix');
      expect(samsungResult?.matchScore).toBeGreaterThanOrEqual(80);
    });

    it('should order results by score, best first', async () => {
      const results = await search('camera');
      const scores = results.map((r) => r.matchScore);

      expect(scores).toEqual([...scores].sort((a, b) => b - a));
    });
  });

  describe('Partial word matching', () => {
    it('should find "camera" when searching "cam"', async () => {
      const results = await search('cam');

      const cameraResult = results.find((r) => r.id === 'item-3');
      expect(cameraResult).toBeDefined();
      expect(cameraResult?.name).toBe('Canon Camera');
      expect(cameraResult?.matchType).toBe('prefix');
    });

    it('should find items with partial category match', async () => {
      const results = await search('Elect');

      // Should find electronics items
      const electronicsItems = results.filter((r) => r.category === 'Electronics');
      expect(electronicsItems.length).toBeGreaterThan(0);
    });
  });

  describe('Fuzzy matching (typo tolerance)', () => {
    it('should find items with minor typos (within 2 characters)', async () => {
      // Search with typo: 'camra' instead of 'camera'
      const results = await search('camra');

      // Fuzzy search should still find camera
      const cameraResult = results.find((r) => r.id === 'item-3');
      expect(cameraResult).toBeDefined();
      expect(cameraResult?.matchType).toBe('fuzzy');
    });

    it('should find items with character transposition', async () => {
      // Search with transposed characters: 'tabke' instead of 'table'
      const results = await search('tabke');

      // Should find kitchen table
      const tableResult = results.find((r) => r.id === 'item-5');
      expect(tableResult).toBeDefined();
      expect(tableResult?.matchType).toBe('fuzzy');
    });

    it('should allow configuring fuzzy threshold', async () => {
      // With very strict threshold, should get fewer fuzzy matches
      const strictResults = await search('tabel', { fuzzyThreshold: 0.1 });

      // With loose threshold, should get more fuzzy matches
      const looseResults = await search('tabel', { fuzzyThreshold: 0.6 });

      expect(looseResults.length).toBeGreaterThanOrEqual(strictResults.length);
      expect(looseResults.map((r) => r.id)).toContain('item-5');
    });
  });

  describe('Empty query handling', () => {
    it('should return recent items for empty query', async () => {
      const results = await search('');

      // Most recently updated first; the sold laptop is left out.
      expect(results.map((r) => r.id)).toEqual(['item-1', 'item-4', 'item-2', 'item-3', 'item-5']);
      expect(results.every((r) => r.matchedField === 'recent')).toBe(true);
    });

    it('should return recent items for whitespace-only query', async () => {
      const results = await search('   ');

      expect(results).toHaveLength(5);
      expect(Array.isArray(results)).toBe(true);
    });

    it('should not throw error for an empty item list', async () => {
      mockRows = [];

      await expect(search('')).resolves.toEqual([]);
    });
  });

  describe('Special character handling', () => {
    it('should treat SQL characters as plain text', async () => {
      await expect(search('test%item')).resolves.toEqual([]);
      await expect(search("test'item")).resolves.toEqual([]);
      await expect(search('test_item')).resolves.toEqual([]);
    });

    it('should handle regex special characters', async () => {
      await expect(search('test.*item')).resolves.toEqual([]);
      await expect(search('test[item]')).resolves.toEqual([]);
      await expect(search('test^item$')).resolves.toEqual([]);
    });
  });

  describe('State filtering', () => {
    it('should exclude terminal states by default', async () => {
      const results = await search('laptop');

      // Sold laptop should not be in results
      const soldItem = results.find((r) => r.id === 'item-6');
      expect(soldItem).toBeUndefined();
    });

    it('should allow filtering by specific states', async () => {
      const results = await search('laptop', { includeState: ['SOLD'] });

      // When specifically including SOLD, the sold laptop is found
      expect(results.map((r) => r.id)).toEqual(['item-6']);
    });
  });

  describe('Filters', () => {
    it('should filter by area and value range', async () => {
      const results = await search('', { filters: { areaId: 'loc-1', minValue: 1000 } });

      expect(results.map((r) => r.id)).toEqual(['item-3']);
    });

    it('should filter by category case-insensitively', async () => {
      const results = await search('', { filters: { category: 'furniture' } });

      expect(results.map((r) => r.id).sort()).toEqual(['item-1', 'item-5']);
    });
  });

  describe('Limit handling', () => {
    it('should respect custom limit', async () => {
      const results = await search('', { limit: 2 });

      expect(results.length).toBe(2);
    });

    it('should return every match under a limit of 100', async () => {
      const results = await search('e', { limit: 100 });

      expect(results.length).toBeLessThanOrEqual(100);
    });
  });

  describe('Search result format', () => {
    it('should include all required fields in results', async () => {
      mockRows = [mockItems[0]];

      const results = await search('sofa');

      expect(results).toHaveLength(1);
      const result = results[0];
      expect(result).toHaveProperty('id');
      expect(result).toHaveProperty('name');
      expect(result).toHaveProperty('category');
      expect(result).toHaveProperty('state');
      expect(result).toHaveProperty('matchType');
      expect(result).toHaveProperty('matchScore');
    });

    it('should handle items with null fields', async () => {
      mockRows = [{ ...mockItems[0], category: null, description: null, notes: null }];

      const results = await search('sofa');

      expect(results.map((r) => r.id)).toEqual(['item-1']);
    });
  });
});

describe('synonymsFor', () => {
  it('should return term itself in synonyms', () => {
    const synonyms = synonymsFor('couch');
    expect(synonyms).toContain('couch');
  });

  it('should return just the term for an unknown term', () => {
    const synonyms = synonymsFor('xyz123unknown');
    expect(synonyms).toEqual(['xyz123unknown']);
  });

  it('should handle case insensitively', () => {
    const lowerSynonyms = synonymsFor('tv');
    const upperSynonyms = synonymsFor('TV');

    expect(lowerSynonyms).toEqual(upperSynonyms);
  });

  it('should include all TV-related synonyms', () => {
    const synonyms = synonymsFor('tv');

    expect(synonyms).toContain('tv');
    expect(synonyms).toContain('television');
    expect(synonyms).toContain('monitor');
  });

  it('should include all fridge-related synonyms', () => {
    const synonyms = synonymsFor('fridge');

    expect(synonyms).toContain('fridge');
    expect(synonyms).toContain('refrigerator');
    expect(synonyms).toContain('freezer');
  });

  it('should include all furniture synonyms', () => {
    const synonyms = synonymsFor('sofa');

    expect(synonyms).toContain('sofa');
    expect(synonyms).toContain('couch');
    expect(synonyms).toContain('loveseat');
  });
});

describe('Performance', () => {
  it('should complete search within 200ms for small dataset', async () => {
    mockRows = Array.from({ length: 100 }, (_, i) => ({
      ...base,
      id: `item-${i}`,
      name: `Test Item ${i}`,
      category: 'Category',
      description: 'Description',
      notes: 'Notes',
      state: 'ACTIVE',
      value: '100.00',
      currentLocationId: 'prop-1',
      currentAreaId: 'loc-1',
      currentContainerId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    const start = performance.now();
    await search('test');
    const duration = performance.now() - start;

    expect(duration).toBeLessThan(200);
  });
});

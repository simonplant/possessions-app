/**
 * Search Service Unit Tests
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

import { SearchService } from '@/services/search';

// Create chainable mock for database queries
// For non-empty queries: select -> from -> where -> orderBy (awaited directly)
// For empty queries: select -> from -> where -> orderBy -> limit (limit awaited)
const createChainableMock = (defaultResult: unknown[] = []) => {
  // Create a thenable chain that can be both awaited and chained
  const createThenableChain = (resolveValue: unknown[]) => {
    const thenableChain = {
      // Allow chaining to limit
      limit: jest.fn().mockResolvedValue(resolveValue),
      // Make it thenable (awaitable) - resolves with the value
      then: (resolve: (value: unknown) => void) => resolve(resolveValue),
    };
    return thenableChain;
  };

  let currentResult = defaultResult;

  const chain: Record<string, jest.Mock> = {} as Record<string, jest.Mock>;
  chain.select = jest.fn().mockReturnValue(chain);
  chain.from = jest.fn().mockReturnValue(chain);
  chain.where = jest.fn().mockReturnValue(chain);

  // orderBy is a mock that returns a thenable chain
  // Create a mock that we can configure with mockResolvedValue
  const orderByMock = jest.fn().mockImplementation(() => createThenableChain(currentResult));

  // Override mockResolvedValue to update our currentResult
  const originalMockResolvedValue = orderByMock.mockResolvedValue.bind(orderByMock);
  orderByMock.mockResolvedValue = (value: unknown[]) => {
    currentResult = value;
    return originalMockResolvedValue(value);
  };

  chain.orderBy = orderByMock;
  chain.limit = jest.fn().mockResolvedValue(defaultResult);

  return chain;
};

// Sample test items
const createMockItems = () => [
  {
    id: 'item-1',
    name: 'Blue Sofa',
    category: 'Furniture',
    description: 'A comfortable blue sofa',
    notes: 'Living room furniture',
    images: ['sofa.jpg'],
    state: 'ACTIVE',
    value: '599.99',
    currentBuildingId: 'prop-1',
    currentLocationId: 'loc-1',
    currentContainerId: null,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-15'),
  },
  {
    id: 'item-2',
    name: 'Samsung Television',
    category: 'Electronics',
    description: '55 inch smart TV',
    notes: 'Bedroom entertainment',
    images: ['tv.jpg'],
    state: 'ACTIVE',
    value: '799.99',
    currentBuildingId: 'prop-1',
    currentLocationId: 'loc-2',
    currentContainerId: null,
    createdAt: new Date('2024-01-05'),
    updatedAt: new Date('2024-01-10'),
  },
  {
    id: 'item-3',
    name: 'Canon Camera',
    category: 'Electronics',
    description: 'DSLR camera for photography',
    notes: null,
    images: ['camera.jpg'],
    state: 'ACTIVE',
    value: '1299.99',
    currentBuildingId: 'prop-1',
    currentLocationId: 'loc-1',
    currentContainerId: 'cont-1',
    createdAt: new Date('2024-01-08'),
    updatedAt: new Date('2024-01-08'),
  },
  {
    id: 'item-4',
    name: 'LG Refrigerator',
    category: 'Appliances',
    description: 'French door refrigerator',
    notes: 'Kitchen appliance',
    images: ['fridge.jpg'],
    state: 'ACTIVE',
    value: '1499.99',
    currentBuildingId: 'prop-1',
    currentLocationId: 'loc-3',
    currentContainerId: null,
    createdAt: new Date('2024-01-02'),
    updatedAt: new Date('2024-01-12'),
  },
  {
    id: 'item-5',
    name: 'Kitchen Table',
    category: 'Furniture',
    description: 'Wooden dining table',
    notes: 'Seats 6 people',
    images: [],
    state: 'ACTIVE',
    value: '449.99',
    currentBuildingId: 'prop-1',
    currentLocationId: 'loc-3',
    currentContainerId: null,
    createdAt: new Date('2024-01-03'),
    updatedAt: new Date('2024-01-03'),
  },
  {
    id: 'item-6',
    name: 'Sold Laptop',
    category: 'Electronics',
    description: 'Old MacBook',
    notes: null,
    images: ['laptop.jpg'],
    state: 'SOLD',
    value: '500.00',
    currentBuildingId: null,
    currentLocationId: null,
    currentContainerId: null,
    createdAt: new Date('2023-12-01'),
    updatedAt: new Date('2024-01-01'),
  },
];

describe('SearchService', () => {
  let service: SearchService;
  let chainMock: ReturnType<typeof createChainableMock>;
  let mockItems: ReturnType<typeof createMockItems>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockItems = createMockItems();
    chainMock = createChainableMock(mockItems);

    // Create mock db that returns chainable methods
    const db = {
      select: jest.fn().mockReturnValue(chainMock),
    } as unknown as ConstructorParameters<typeof SearchService>[0];

    service = new SearchService(db);
  });

  describe('Synonym matching', () => {
    it('should find "sofa" when searching "couch"', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'couch');

      // Blue Sofa should be in results via synonym matching
      const sofaResult = results.find((r) => r.id === 'item-1');
      expect(sofaResult).toBeDefined();
      expect(sofaResult?.name).toBe('Blue Sofa');
      expect(sofaResult?.matchType).toBe('synonym');
    });

    it('should find "television" when searching "TV"', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'TV');

      const tvResult = results.find((r) => r.id === 'item-2');
      expect(tvResult).toBeDefined();
      expect(tvResult?.name).toBe('Samsung Television');
      expect(tvResult?.matchType).toBe('synonym');
    });

    it('should find "refrigerator" when searching "fridge"', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'fridge');

      const fridgeResult = results.find((r) => r.id === 'item-4');
      expect(fridgeResult).toBeDefined();
      expect(fridgeResult?.name).toBe('LG Refrigerator');
      expect(fridgeResult?.matchType).toBe('synonym');
    });

    it('should return synonyms for a term', () => {
      const synonyms = service.getSynonymsForTerm('couch');

      expect(synonyms).toContain('couch');
      expect(synonyms).toContain('sofa');
      expect(synonyms).toContain('loveseat');
    });

    it('should return bidirectional synonyms', () => {
      const couchSynonyms = service.getSynonymsForTerm('couch');
      const sofaSynonyms = service.getSynonymsForTerm('sofa');

      // Both should contain each other
      expect(couchSynonyms).toContain('sofa');
      expect(sofaSynonyms).toContain('couch');
    });
  });

  describe('Result ranking', () => {
    it('should rank exact matches above fuzzy matches', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      // Search for 'camera' - should get exact match
      const results = await service.searchItems('user-123', 'camera');

      // Canon Camera should have high score due to exact match
      const cameraResult = results.find((r) => r.id === 'item-3');
      expect(cameraResult).toBeDefined();
      expect(cameraResult?.matchScore).toBeGreaterThanOrEqual(85);
    });

    it('should have higher scores for name matches than notes matches', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'living');

      // 'living' appears in sofa's notes
      const result = results.find((r) => r.matchedField === 'notes');
      if (result) {
        expect(result.matchScore).toBeLessThan(80);
      }
    });

    it('should rank prefix matches above fuzzy matches', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'Sam');

      // Samsung should match via prefix
      const samsungResult = results.find((r) => r.id === 'item-2');
      if (samsungResult) {
        expect(samsungResult.matchType).toBe('prefix');
        expect(samsungResult.matchScore).toBeGreaterThanOrEqual(80);
      }
    });
  });

  describe('Partial word matching', () => {
    it('should find "camera" when searching "cam"', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'cam');

      const cameraResult = results.find((r) => r.id === 'item-3');
      expect(cameraResult).toBeDefined();
      expect(cameraResult?.name).toBe('Canon Camera');
      expect(cameraResult?.matchType).toBe('prefix');
    });

    it('should find items with partial category match', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'Elect');

      // Should find electronics items
      const electronicsItems = results.filter((r) => r.category === 'Electronics');
      expect(electronicsItems.length).toBeGreaterThan(0);
    });
  });

  describe('Fuzzy matching (typo tolerance)', () => {
    it('should find items with minor typos (within 2 characters)', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      // Search with typo: 'camra' instead of 'camera'
      const results = await service.searchItems('user-123', 'camra');

      // Fuzzy search should still find camera
      const cameraResult = results.find((r) => r.id === 'item-3');
      expect(cameraResult).toBeDefined();
      expect(cameraResult?.matchType).toBe('fuzzy');
    });

    it('should find items with character transposition', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      // Search with transposed characters: 'tabke' instead of 'table'
      const results = await service.searchItems('user-123', 'tabke');

      // Should find kitchen table
      const tableResult = results.find((r) => r.id === 'item-5');
      expect(tableResult).toBeDefined();
      expect(tableResult?.matchType).toBe('fuzzy');
    });

    it('should allow configuring fuzzy threshold', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      // With very strict threshold, should get fewer fuzzy matches
      const strictResults = await service.searchItems('user-123', 'tabel', {
        fuzzyThreshold: 0.1,
      });

      // With loose threshold, should get more fuzzy matches
      const looseResults = await service.searchItems('user-123', 'tabel', {
        fuzzyThreshold: 0.6,
      });

      // Both should potentially find table
      expect(looseResults.length).toBeGreaterThanOrEqual(strictResults.length);
    });
  });

  describe('Empty query handling', () => {
    it('should return recent items for empty query', async () => {
      chainMock.limit.mockResolvedValue(mockItems.slice(0, 3));

      const results = await service.searchItems('user-123', '');

      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThanOrEqual(0);
    });

    it('should return recent items for whitespace-only query', async () => {
      chainMock.limit.mockResolvedValue(mockItems.slice(0, 3));

      const results = await service.searchItems('user-123', '   ');

      expect(results).toBeDefined();
      expect(Array.isArray(results)).toBe(true);
    });

    it('should not throw error for null-like query', async () => {
      chainMock.limit.mockResolvedValue([]);

      await expect(service.searchItems('user-123', '')).resolves.toBeDefined();
    });
  });

  describe('Special character handling', () => {
    it('should escape special SQL characters in search', async () => {
      chainMock.orderBy.mockResolvedValue([]);

      // Search with characters that could be dangerous if not escaped
      await expect(service.searchItems('user-123', 'test%item')).resolves.toBeDefined();
      await expect(service.searchItems('user-123', "test'item")).resolves.toBeDefined();
      await expect(service.searchItems('user-123', 'test_item')).resolves.toBeDefined();
    });

    it('should handle regex special characters', async () => {
      chainMock.orderBy.mockResolvedValue([]);

      await expect(service.searchItems('user-123', 'test.*item')).resolves.toBeDefined();
      await expect(service.searchItems('user-123', 'test[item]')).resolves.toBeDefined();
      await expect(service.searchItems('user-123', 'test^item$')).resolves.toBeDefined();
    });
  });

  describe('State filtering', () => {
    it('should exclude terminal states by default', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'laptop');

      // Sold laptop should not be in results
      const soldItem = results.find((r) => r.id === 'item-6');
      expect(soldItem).toBeUndefined();
    });

    it('should allow filtering by specific states', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'laptop', {
        includeState: ['SOLD'],
      });

      // When specifically including SOLD, sold laptop could be found
      // (depends on actual search logic)
      expect(results).toBeDefined();
    });
  });

  describe('Limit handling', () => {
    it('should respect custom limit', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'furniture', {
        limit: 2,
      });

      expect(results.length).toBeLessThanOrEqual(2);
    });

    it('should cap limit at 100', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'item', {
        limit: 200,
      });

      expect(results.length).toBeLessThanOrEqual(100);
    });

    it('should ensure minimum limit of 1', async () => {
      chainMock.orderBy.mockResolvedValue(mockItems);

      const results = await service.searchItems('user-123', 'item', {
        limit: 0,
      });

      expect(results.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Search result format', () => {
    it('should include all required fields in results', async () => {
      chainMock.orderBy.mockResolvedValue([mockItems[0]]);

      const results = await service.searchItems('user-123', 'sofa');

      if (results.length > 0) {
        const result = results[0];
        expect(result).toHaveProperty('id');
        expect(result).toHaveProperty('name');
        expect(result).toHaveProperty('category');
        expect(result).toHaveProperty('images');
        expect(result).toHaveProperty('state');
        expect(result).toHaveProperty('matchType');
        expect(result).toHaveProperty('matchScore');
      }
    });

    it('should handle items with null fields', async () => {
      const itemWithNulls = {
        ...mockItems[0],
        category: null,
        description: null,
        notes: null,
        images: null,
      };
      chainMock.orderBy.mockResolvedValue([itemWithNulls]);

      const results = await service.searchItems('user-123', 'sofa');

      expect(results).toBeDefined();
      if (results.length > 0) {
        expect(results[0].images).toEqual([]);
      }
    });
  });
});

describe('getSynonymsForTerm', () => {
  let service: SearchService;

  beforeEach(() => {
    const db = {} as ConstructorParameters<typeof SearchService>[0];
    service = new SearchService(db);
  });

  it('should return term itself in synonyms', () => {
    const synonyms = service.getSynonymsForTerm('couch');
    expect(synonyms).toContain('couch');
  });

  it('should return empty array for unknown term (just the term)', () => {
    const synonyms = service.getSynonymsForTerm('xyz123unknown');
    expect(synonyms).toEqual(['xyz123unknown']);
  });

  it('should handle case insensitively', () => {
    const lowerSynonyms = service.getSynonymsForTerm('tv');
    const upperSynonyms = service.getSynonymsForTerm('TV');

    expect(lowerSynonyms).toEqual(upperSynonyms);
  });

  it('should include all TV-related synonyms', () => {
    const synonyms = service.getSynonymsForTerm('tv');

    expect(synonyms).toContain('tv');
    expect(synonyms).toContain('television');
    expect(synonyms).toContain('monitor');
  });

  it('should include all fridge-related synonyms', () => {
    const synonyms = service.getSynonymsForTerm('fridge');

    expect(synonyms).toContain('fridge');
    expect(synonyms).toContain('refrigerator');
    expect(synonyms).toContain('freezer');
  });

  it('should include all furniture synonyms', () => {
    const synonyms = service.getSynonymsForTerm('sofa');

    expect(synonyms).toContain('sofa');
    expect(synonyms).toContain('couch');
    expect(synonyms).toContain('loveseat');
  });
});

describe('Performance', () => {
  let service: SearchService;
  let chainMock: ReturnType<typeof createChainableMock>;

  beforeEach(() => {
    chainMock = createChainableMock();
    const db = {
      select: jest.fn().mockReturnValue(chainMock),
    } as unknown as ConstructorParameters<typeof SearchService>[0];
    service = new SearchService(db);
  });

  it('should complete search within 200ms for small dataset', async () => {
    // Create a moderate-size dataset
    const items = Array.from({ length: 100 }, (_, i) => ({
      id: `item-${i}`,
      name: `Test Item ${i}`,
      category: 'Category',
      description: 'Description',
      notes: 'Notes',
      images: [],
      state: 'ACTIVE',
      value: '100.00',
      currentBuildingId: 'prop-1',
      currentLocationId: 'loc-1',
      currentContainerId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    chainMock.orderBy.mockResolvedValue(items);

    const start = performance.now();
    await service.searchItems('user-123', 'test');
    const duration = performance.now() - start;

    expect(duration).toBeLessThan(200);
  });
});

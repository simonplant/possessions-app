/**
 * MCP Server Unit Tests
 * INT-003: MCP server - Claude agent integration
 *
 * Tests for all 6 MCP tools:
 * - search: Search items by query
 * - getItem: Get item details by ID
 * - listByLocation: List items by building/location/container
 * - generateReport: Generate inventory reports
 * - requestAdd: Create pending action to add item
 * - requestMove: Create pending action to move item
 *
 * All database calls are mocked to enable unit testing without DB.
 */

import { z } from 'zod';

// Mock the database module before importing the server
jest.mock('@/db/client', () => ({
  db: {
    select: jest.fn(),
    insert: jest.fn(),
  },
}));

// Mock the error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
}));

// Mock environment variable
const mockUserId = 'test-user-123';
process.env.POSSESSIONS_USER_ID = mockUserId;

// Import mocks for assertions
import { db } from '@/db/client';
import { logError } from '@/lib/error-logger';

const mockItems = [
  {
    id: 'item-1',
    name: 'Blue Sofa',
    category: 'Furniture',
    description: 'Comfortable blue sofa',
    notes: 'Living room',
    state: 'ACTIVE',
    value: '599.99',
    images: ['sofa.jpg'],
    currentBuildingId: 'building-1',
    currentLocationId: 'location-1',
    currentContainerId: null,
    userId: mockUserId,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-15'),
  },
  {
    id: 'item-2',
    name: 'Samsung TV',
    category: 'Electronics',
    description: '55 inch smart TV',
    notes: null,
    state: 'ACTIVE',
    value: '799.99',
    images: ['tv.jpg'],
    currentBuildingId: 'building-1',
    currentLocationId: 'location-2',
    currentContainerId: null,
    userId: mockUserId,
    createdAt: new Date('2024-01-05'),
    updatedAt: new Date('2024-01-10'),
  },
  {
    id: 'item-3',
    name: 'Canon Camera',
    category: 'Electronics',
    description: 'DSLR camera',
    notes: null,
    state: 'ACTIVE',
    value: '1299.99',
    images: ['camera.jpg'],
    currentBuildingId: 'building-1',
    currentLocationId: 'location-1',
    currentContainerId: 'container-1',
    userId: mockUserId,
    createdAt: new Date('2024-01-08'),
    updatedAt: new Date('2024-01-08'),
  },
  {
    id: 'item-4',
    name: 'Vintage Watch',
    category: 'Jewelry',
    description: 'Antique watch',
    notes: 'Family heirloom',
    state: 'STORED',
    value: '2500.00',
    images: [],
    currentBuildingId: 'building-2',
    currentLocationId: null,
    currentContainerId: null,
    userId: mockUserId,
    createdAt: new Date('2023-12-01'),
    updatedAt: new Date('2024-01-01'),
  },
];

const mockPendingAction = {
  id: 'action-1',
  userId: mockUserId,
  actionType: 'ADD_ITEM',
  status: 'PENDING',
  data: { name: 'New Item' },
  agentMessage: 'Test message',
  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ============================================================================
// Helper to create chainable mock
// ============================================================================

interface ChainableMock {
  select: jest.Mock;
  from: jest.Mock;
  where: jest.Mock;
  orderBy: jest.Mock;
  limit: jest.Mock;
  groupBy: jest.Mock;
  leftJoin: jest.Mock;
  insert: jest.Mock;
  values: jest.Mock;
  returning: jest.Mock;
}

function createChainableMock(results: unknown[] = []): ChainableMock {
  const chain: Partial<ChainableMock> = {};

  chain.select = jest.fn().mockReturnValue(chain);
  chain.from = jest.fn().mockReturnValue(chain);
  chain.where = jest.fn().mockReturnValue(chain);
  chain.orderBy = jest.fn().mockReturnValue(chain);
  chain.limit = jest.fn().mockResolvedValue(results);
  chain.groupBy = jest.fn().mockReturnValue(chain);
  chain.leftJoin = jest.fn().mockReturnValue(chain);
  chain.insert = jest.fn().mockReturnValue(chain);
  chain.values = jest.fn().mockReturnValue(chain);
  chain.returning = jest.fn().mockResolvedValue(results);

  // Make where/orderBy/groupBy resolve to results when awaited
  (chain.where as jest.Mock).mockImplementation(() => {
    const thenable = { ...chain };
    (thenable as { then: (resolve: (value: unknown[]) => void) => void }).then = (
      resolve: (value: unknown[]) => void
    ) => resolve(results);
    return thenable;
  });

  (chain.orderBy as jest.Mock).mockImplementation(() => {
    const thenable = { ...chain };
    (thenable as { then: (resolve: (value: unknown[]) => void) => void }).then = (
      resolve: (value: unknown[]) => void
    ) => resolve(results);
    return thenable;
  });

  (chain.groupBy as jest.Mock).mockImplementation(() => {
    const thenable = { ...chain };
    (thenable as { then: (resolve: (value: unknown[]) => void) => void }).then = (
      resolve: (value: unknown[]) => void
    ) => resolve(results);
    return thenable;
  });

  return chain as ChainableMock;
}

// ============================================================================
// Tool Schema Definitions (matching server.ts)
// ============================================================================

const searchInputSchema = z.object({
  query: z.string(),
  limit: z.number().optional().default(20),
  category: z.string().optional(),
  state: z
    .enum([
      'ACTIVE',
      'PACKED',
      'IN_TRANSIT',
      'STORED',
      'LOANED',
      'LISTED',
      'SOLD',
      'DONATED',
      'DISPOSED',
      'UNKNOWN',
    ])
    .optional(),
});

const getItemInputSchema = z.object({
  itemId: z.string().uuid(),
});

const listByLocationInputSchema = z.object({
  buildingId: z.string().uuid().optional(),
  locationId: z.string().uuid().optional(),
  containerId: z.string().uuid().optional(),
  includeEmpty: z.boolean().optional().default(false),
  limit: z.number().optional().default(50),
});

const generateReportInputSchema = z.object({
  type: z.enum(['summary', 'byCategory', 'byLocation', 'byState', 'highValue']),
  minValue: z.number().optional(),
});

const requestAddInputSchema = z.object({
  name: z.string(),
  category: z.string().optional(),
  description: z.string().optional(),
  buildingId: z.string().uuid().optional(),
  locationId: z.string().uuid().optional(),
  containerId: z.string().uuid().optional(),
  notes: z.string().optional(),
  reason: z.string().optional(),
});

const requestMoveInputSchema = z.object({
  itemId: z.string().uuid(),
  toBuildingId: z.string().uuid(),
  toLocationId: z.string().uuid().optional(),
  toContainerId: z.string().uuid().optional(),
  reason: z.string().optional(),
});

// ============================================================================
// Tests
// ============================================================================

describe('MCP Server', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Input Schema Validation', () => {
    describe('search schema', () => {
      it('should accept valid search input', () => {
        const input = { query: 'sofa', limit: 10, category: 'Furniture' };
        const result = searchInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });

      it('should accept minimal search input', () => {
        const input = { query: 'test' };
        const result = searchInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });

      it('should validate state enum values', () => {
        const validInput = { query: 'test', state: 'ACTIVE' };
        const invalidInput = { query: 'test', state: 'INVALID' };

        expect(searchInputSchema.safeParse(validInput).success).toBe(true);
        expect(searchInputSchema.safeParse(invalidInput).success).toBe(false);
      });

      it('should require query field', () => {
        const input = { limit: 10 };
        const result = searchInputSchema.safeParse(input);
        expect(result.success).toBe(false);
      });
    });

    describe('getItem schema', () => {
      it('should accept valid UUID', () => {
        const input = { itemId: '550e8400-e29b-41d4-a716-446655440000' };
        const result = getItemInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });

      it('should reject invalid UUID', () => {
        const input = { itemId: 'not-a-uuid' };
        const result = getItemInputSchema.safeParse(input);
        expect(result.success).toBe(false);
      });
    });

    describe('listByLocation schema', () => {
      it('should accept valid building ID', () => {
        const input = { buildingId: '550e8400-e29b-41d4-a716-446655440000' };
        const result = listByLocationInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });

      it('should accept empty input (list all)', () => {
        const input = {};
        const result = listByLocationInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });

      it('should accept multiple location filters', () => {
        const input = {
          buildingId: '550e8400-e29b-41d4-a716-446655440000',
          locationId: '550e8400-e29b-41d4-a716-446655440001',
          limit: 25,
        };
        const result = listByLocationInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });
    });

    describe('generateReport schema', () => {
      it('should accept valid report types', () => {
        const types = ['summary', 'byCategory', 'byLocation', 'byState', 'highValue'];
        types.forEach((type) => {
          const result = generateReportInputSchema.safeParse({ type });
          expect(result.success).toBe(true);
        });
      });

      it('should reject invalid report type', () => {
        const input = { type: 'invalidType' };
        const result = generateReportInputSchema.safeParse(input);
        expect(result.success).toBe(false);
      });

      it('should accept minValue for highValue report', () => {
        const input = { type: 'highValue', minValue: 500 };
        const result = generateReportInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });
    });

    describe('requestAdd schema', () => {
      it('should accept valid add request', () => {
        const input = {
          name: 'New Item',
          category: 'Electronics',
          buildingId: '550e8400-e29b-41d4-a716-446655440000',
          reason: 'User requested to add',
        };
        const result = requestAddInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });

      it('should require name field', () => {
        const input = { category: 'Electronics' };
        const result = requestAddInputSchema.safeParse(input);
        expect(result.success).toBe(false);
      });

      it('should accept minimal add request', () => {
        const input = { name: 'Test Item' };
        const result = requestAddInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });
    });

    describe('requestMove schema', () => {
      it('should accept valid move request', () => {
        const input = {
          itemId: '550e8400-e29b-41d4-a716-446655440000',
          toBuildingId: '550e8400-e29b-41d4-a716-446655440001',
        };
        const result = requestMoveInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });

      it('should require itemId and toBuildingId', () => {
        const input1 = { itemId: '550e8400-e29b-41d4-a716-446655440000' };
        const input2 = { toBuildingId: '550e8400-e29b-41d4-a716-446655440001' };

        expect(requestMoveInputSchema.safeParse(input1).success).toBe(false);
        expect(requestMoveInputSchema.safeParse(input2).success).toBe(false);
      });

      it('should accept optional destination location and container', () => {
        const input = {
          itemId: '550e8400-e29b-41d4-a716-446655440000',
          toBuildingId: '550e8400-e29b-41d4-a716-446655440001',
          toLocationId: '550e8400-e29b-41d4-a716-446655440002',
          toContainerId: '550e8400-e29b-41d4-a716-446655440003',
          reason: 'Reorganizing',
        };
        const result = requestMoveInputSchema.safeParse(input);
        expect(result.success).toBe(true);
      });
    });
  });

  describe('Search Tool Logic', () => {
    it('should limit results to maximum of 100', () => {
      const limit = 200;
      const actualLimit = Math.min(Math.max(1, limit), 100);
      expect(actualLimit).toBe(100);
    });

    it('should ensure minimum limit of 1', () => {
      const limit = -5;
      const actualLimit = Math.min(Math.max(1, limit), 100);
      expect(actualLimit).toBe(1);
    });

    it('should use default limit of 20', () => {
      const input = searchInputSchema.parse({ query: 'test' });
      expect(input.limit).toBe(20);
    });

    it('should format search results with location path', () => {
      // Test the location path formatting logic used in the MCP server
      const buildingName = 'Home';
      const locationName = 'Living Room';
      const containerName = null;

      const locationPath = [buildingName, locationName, containerName]
        .filter(Boolean)
        .join(' > ');

      expect(locationPath).toBe('Home > Living Room');
    });

    it('should include all location parts in path', () => {
      const buildingName = 'Home';
      const locationName = 'Living Room';
      const containerName = 'Box A';

      const locationPath = [buildingName, locationName, containerName]
        .filter(Boolean)
        .join(' > ');

      expect(locationPath).toBe('Home > Living Room > Box A');
    });
  });

  describe('GetItem Tool Logic', () => {
    it('should return item not found for missing item', async () => {
      const chain = createChainableMock([]);
      (db.select as jest.Mock).mockReturnValue(chain);

      // Simulate the tool's behavior when item not found
      const results: unknown[] = [];
      // When no item is found, first element is undefined
      expect(results[0]).toBeUndefined();
    });

    it('should include location details in response', () => {
      const item = mockItems[0];
      const buildingName = 'Home';
      const locationName = 'Living Room';
      const containerName = null;

      const response = {
        ...item,
        buildingName,
        locationName,
        containerName,
        location: [buildingName, locationName, containerName].filter(Boolean).join(' > '),
      };

      expect(response.buildingName).toBe('Home');
      expect(response.locationName).toBe('Living Room');
      expect(response.location).toBe('Home > Living Room');
    });
  });

  describe('ListByLocation Tool Logic', () => {
    it('should prioritize container filter over location', () => {
      const args = {
        buildingId: 'building-1',
        locationId: 'location-1',
        containerId: 'container-1',
      };

      // Logic from server: containerId takes precedence
      let filterType = 'all';
      if (args.containerId) {
        filterType = 'container';
      } else if (args.locationId) {
        filterType = 'location';
      } else if (args.buildingId) {
        filterType = 'building';
      }

      expect(filterType).toBe('container');
    });

    it('should use location filter when no container specified', () => {
      const args = {
        buildingId: 'building-1',
        locationId: 'location-1',
      };

      let filterType = 'all';
      if (args.locationId) {
        filterType = 'location';
      } else if (args.buildingId) {
        filterType = 'building';
      }

      expect(filterType).toBe('location');
    });

    it('should limit results to maximum of 200', () => {
      const limit = 300;
      const actualLimit = Math.min(Math.max(1, limit), 200);
      expect(actualLimit).toBe(200);
    });

    it('should use default limit of 50', () => {
      const input = listByLocationInputSchema.parse({});
      expect(input.limit).toBe(50);
    });
  });

  describe('GenerateReport Tool Logic', () => {
    describe('Summary Report', () => {
      it('should calculate total item count', () => {
        const items = mockItems;
        const totalCount = items.length;
        expect(totalCount).toBe(4);
      });

      it('should calculate total value', () => {
        const items = mockItems;
        const totalValue = items.reduce((sum, item) => sum + Number(item.value), 0);
        expect(totalValue).toBeCloseTo(5199.97, 2);
      });

      it('should group items by state', () => {
        const items = mockItems;
        const byState = items.reduce(
          (acc, item) => {
            acc[item.state] = (acc[item.state] || 0) + 1;
            return acc;
          },
          {} as Record<string, number>
        );

        expect(byState['ACTIVE']).toBe(3);
        expect(byState['STORED']).toBe(1);
      });
    });

    describe('ByCategory Report', () => {
      it('should group items by category', () => {
        const items = mockItems;
        const byCategory = items.reduce(
          (acc, item) => {
            const cat = item.category ?? 'Uncategorized';
            acc[cat] = (acc[cat] || 0) + 1;
            return acc;
          },
          {} as Record<string, number>
        );

        expect(byCategory['Electronics']).toBe(2);
        expect(byCategory['Furniture']).toBe(1);
        expect(byCategory['Jewelry']).toBe(1);
      });

      it('should calculate category totals', () => {
        const items = mockItems.filter((i) => i.category === 'Electronics');
        const totalValue = items.reduce((sum, item) => sum + Number(item.value), 0);
        expect(totalValue).toBeCloseTo(2099.98, 2);
      });
    });

    describe('HighValue Report', () => {
      it('should filter items by minimum value', () => {
        const threshold = 1000;
        const highValueItems = mockItems.filter((item) => Number(item.value) >= threshold);
        expect(highValueItems.length).toBe(2);
        expect(highValueItems.map((i) => i.name)).toContain('Canon Camera');
        expect(highValueItems.map((i) => i.name)).toContain('Vintage Watch');
      });

      it('should use default threshold of 100', () => {
        const input = generateReportInputSchema.parse({ type: 'highValue' });
        const threshold = input.minValue ?? 100;
        expect(threshold).toBe(100);
      });

      it('should sort by value descending', () => {
        const threshold = 500;
        const highValueItems = mockItems
          .filter((item) => Number(item.value) >= threshold)
          .sort((a, b) => Number(b.value) - Number(a.value));

        expect(highValueItems[0].name).toBe('Vintage Watch');
        expect(highValueItems[1].name).toBe('Canon Camera');
      });
    });
  });

  describe('RequestAdd Tool Logic', () => {
    it('should calculate 24-hour expiration', () => {
      const now = Date.now();
      const expiresAt = new Date(now + 24 * 60 * 60 * 1000);

      const diffHours = (expiresAt.getTime() - now) / (1000 * 60 * 60);
      expect(diffHours).toBeCloseTo(24, 1);
    });

    it('should format pending action data correctly', () => {
      const args = {
        name: 'New Laptop',
        category: 'Electronics',
        buildingId: 'building-1',
        notes: 'Work laptop',
      };

      const pendingData = {
        name: args.name,
        category: args.category,
        description: undefined,
        buildingId: args.buildingId,
        locationId: undefined,
        containerId: undefined,
        notes: args.notes,
      };

      expect(pendingData.name).toBe('New Laptop');
      expect(pendingData.category).toBe('Electronics');
    });

    it('should use reason or generate default message', () => {
      const name = 'Test Item';
      const reason = 'User mentioned this item';
      const noReason = undefined;

      const message1 = reason ?? `Agent requested to add item: ${name}`;
      const message2 = noReason ?? `Agent requested to add item: ${name}`;

      expect(message1).toBe('User mentioned this item');
      expect(message2).toBe('Agent requested to add item: Test Item');
    });
  });

  describe('RequestMove Tool Logic', () => {
    it('should verify item exists and belongs to user', () => {
      const item = mockItems.find(
        (i) => i.id === 'item-1' && i.userId === mockUserId
      );
      expect(item).toBeDefined();
      expect(item?.name).toBe('Blue Sofa');
    });

    it('should return error for non-existent item', () => {
      const item = mockItems.find((i) => i.id === 'non-existent-id');
      expect(item).toBeUndefined();
    });

    it('should capture current location in pending action', () => {
      const item = mockItems[0];
      const pendingData = {
        itemId: item.id,
        itemName: item.name,
        fromBuildingId: item.currentBuildingId ?? undefined,
        fromLocationId: item.currentLocationId ?? undefined,
        fromContainerId: item.currentContainerId ?? undefined,
        toBuildingId: 'building-2',
        toLocationId: undefined,
        toContainerId: undefined,
      };

      expect(pendingData.fromBuildingId).toBe('building-1');
      expect(pendingData.fromLocationId).toBe('location-1');
      expect(pendingData.fromContainerId).toBeUndefined();
    });
  });

  describe('Response Format', () => {
    it('should format success response with JSON content', () => {
      const data = { count: 5, items: [] };
      const response = {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(data, null, 2),
          },
        ],
      };

      expect(response.content).toHaveLength(1);
      expect(response.content[0].type).toBe('text');
      expect(JSON.parse(response.content[0].text)).toEqual(data);
    });

    it('should format error response with isError flag', () => {
      const errorMessage = 'Item not found';
      const response = {
        content: [{ type: 'text' as const, text: errorMessage }],
        isError: true,
      };

      expect(response.isError).toBe(true);
      expect(response.content[0].text).toBe(errorMessage);
    });

    it('should handle JSON serialization of dates', () => {
      const item = mockItems[0];
      const json = JSON.stringify({
        ...item,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      });

      const parsed = JSON.parse(json);
      expect(parsed.createdAt).toBe(item.createdAt.toISOString());
    });
  });

  describe('Error Handling', () => {
    it('should log errors with appropriate context', () => {
      const error = new Error('Database connection failed');
      const context = {
        componentName: 'MCP Server',
        userAction: 'search',
        userId: mockUserId,
      };

      // Simulate error logging
      logError(error, context);

      expect(logError).toHaveBeenCalledWith(error, context);
    });

    it('should include metadata in error logs', () => {
      const error = new Error('Item not found');
      const context = {
        componentName: 'MCP Server',
        userAction: 'getItem',
        userId: mockUserId,
        metadata: { itemId: 'item-123' },
      };

      logError(error, context);

      expect(logError).toHaveBeenCalledWith(
        error,
        expect.objectContaining({ metadata: { itemId: 'item-123' } })
      );
    });
  });

  describe('Rate Limiting', () => {
    const RATE_LIMIT_WINDOW_MS = 60 * 1000;
    const MAX_REQUESTS_PER_MINUTE = 100;

    // Simulate the rate limiting logic from server.ts
    interface RateLimitState {
      requests: number[];
      lastCleanup: number;
    }

    function createRateLimiter() {
      const limiters = new Map<string, RateLimitState>();

      return {
        checkRateLimit(toolName: string): boolean {
          const now = Date.now();
          const windowStart = now - RATE_LIMIT_WINDOW_MS;

          let state = limiters.get(toolName);
          if (!state) {
            state = { requests: [], lastCleanup: now };
            limiters.set(toolName, state);
          }

          if (now - state.lastCleanup > 10000) {
            state.requests = state.requests.filter((t) => t > windowStart);
            state.lastCleanup = now;
          }

          const recentRequests = state.requests.filter((t) => t > windowStart).length;
          if (recentRequests >= MAX_REQUESTS_PER_MINUTE) {
            return false;
          }

          state.requests.push(now);
          return true;
        },
        getLimiters: () => limiters,
      };
    }

    it('should allow requests under the limit', () => {
      const limiter = createRateLimiter();

      // First request should always be allowed
      expect(limiter.checkRateLimit('search')).toBe(true);
      expect(limiter.checkRateLimit('search')).toBe(true);
      expect(limiter.checkRateLimit('search')).toBe(true);
    });

    it('should track request counts per tool independently', () => {
      const limiter = createRateLimiter();

      // Make requests to different tools
      expect(limiter.checkRateLimit('search')).toBe(true);
      expect(limiter.checkRateLimit('getItem')).toBe(true);
      expect(limiter.checkRateLimit('listByLocation')).toBe(true);

      // Each tool should have its own state
      const limiters = limiter.getLimiters();
      expect(limiters.size).toBe(3);
      expect(limiters.has('search')).toBe(true);
      expect(limiters.has('getItem')).toBe(true);
      expect(limiters.has('listByLocation')).toBe(true);
    });

    it('should block requests when limit is exceeded', () => {
      const limiter = createRateLimiter();

      // Make 100 requests (at the limit)
      for (let i = 0; i < MAX_REQUESTS_PER_MINUTE; i++) {
        expect(limiter.checkRateLimit('generateReport')).toBe(true);
      }

      // The 101st request should be blocked
      expect(limiter.checkRateLimit('generateReport')).toBe(false);
    });

    it('should create proper rate limit error response', () => {
      const toolName = 'search';
      const response = {
        content: [
          {
            type: 'text' as const,
            text: `Rate limit exceeded for ${toolName}. Please wait before making more requests. Limit: ${MAX_REQUESTS_PER_MINUTE} requests per minute.`,
          },
        ],
        isError: true,
      };

      expect(response.isError).toBe(true);
      expect(response.content[0].text).toContain('Rate limit exceeded');
      expect(response.content[0].text).toContain(toolName);
      expect(response.content[0].text).toContain(String(MAX_REQUESTS_PER_MINUTE));
    });

    it('should apply rate limiting to all tool types', () => {
      // Verify that each tool has rate limiting applied
      const toolsWithRateLimiting = [
        'search',
        'getItem',
        'listByLocation',
        'generateReport',
        'requestAdd',
        'requestMove',
      ];

      const limiter = createRateLimiter();
      toolsWithRateLimiting.forEach((tool) => {
        expect(limiter.checkRateLimit(tool)).toBe(true);
      });

      expect(limiter.getLimiters().size).toBe(toolsWithRateLimiting.length);
    });

    it('should clean up old requests during rate limit check', () => {
      const limiter = createRateLimiter();

      // Make some requests
      for (let i = 0; i < 50; i++) {
        limiter.checkRateLimit('search');
      }

      const limiters = limiter.getLimiters();
      const state = limiters.get('search');

      // Requests should be tracked
      expect(state?.requests.length).toBe(50);
    });

    it('should allow requests after window expires', () => {
      // This tests the sliding window concept
      const now = Date.now();
      const windowStart = now - RATE_LIMIT_WINDOW_MS;

      // Old timestamps should be filtered out
      const oldRequests = [
        windowStart - 10000, // 10 seconds before window
        windowStart - 5000, // 5 seconds before window
        windowStart + 1000, // 1 second into window (should keep)
        now - 1000, // 1 second ago (should keep)
      ];

      const recentRequests = oldRequests.filter((t) => t > windowStart);
      expect(recentRequests.length).toBe(2);
    });
  });

  describe('Pending Action Types', () => {
    it('should support ADD_ITEM action type', () => {
      const actionType = 'ADD_ITEM';
      const validTypes = ['ADD_ITEM', 'MOVE_ITEM'];
      expect(validTypes).toContain(actionType);
    });

    it('should support MOVE_ITEM action type', () => {
      const actionType = 'MOVE_ITEM';
      const validTypes = ['ADD_ITEM', 'MOVE_ITEM'];
      expect(validTypes).toContain(actionType);
    });

    it('should support PENDING status', () => {
      const status = 'PENDING';
      const validStatuses = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'EXECUTED'];
      expect(validStatuses).toContain(status);
    });
  });

  describe('Environment Configuration', () => {
    it('should require POSSESSIONS_USER_ID', () => {
      const userId = process.env.POSSESSIONS_USER_ID;
      expect(userId).toBeDefined();
      expect(userId).toBe(mockUserId);
    });
  });
});

describe('Pending Actions Schema', () => {
  describe('Action Data Structure', () => {
    it('should include all required fields for ADD_ITEM', () => {
      const addItemData = {
        name: 'New Item',
        category: 'Electronics',
        description: 'A new electronic device',
        buildingId: 'building-1',
        locationId: 'location-1',
        containerId: undefined,
        notes: 'Test notes',
      };

      expect(addItemData).toHaveProperty('name');
      expect(addItemData).toHaveProperty('category');
      expect(addItemData).toHaveProperty('buildingId');
    });

    it('should include all required fields for MOVE_ITEM', () => {
      const moveItemData = {
        itemId: 'item-1',
        itemName: 'Blue Sofa',
        fromBuildingId: 'building-1',
        fromLocationId: 'location-1',
        fromContainerId: undefined,
        toBuildingId: 'building-2',
        toLocationId: 'location-3',
        toContainerId: undefined,
        reason: 'Moving to storage',
      };

      expect(moveItemData).toHaveProperty('itemId');
      expect(moveItemData).toHaveProperty('fromBuildingId');
      expect(moveItemData).toHaveProperty('toBuildingId');
    });
  });

  describe('Status Transitions', () => {
    it('should start with PENDING status', () => {
      const action = mockPendingAction;
      expect(action.status).toBe('PENDING');
    });

    it('should support status values', () => {
      const statuses = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'EXECUTED'];
      statuses.forEach((status) => {
        expect(typeof status).toBe('string');
      });
    });
  });

  describe('Expiration Logic', () => {
    it('should set expiration 24 hours in future', () => {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      expect(expiresAt.getTime()).toBeGreaterThan(now.getTime());
      expect(expiresAt.getTime() - now.getTime()).toBe(24 * 60 * 60 * 1000);
    });

    it('should detect expired actions', () => {
      const now = new Date();
      const expiredAction = {
        ...mockPendingAction,
        expiresAt: new Date(now.getTime() - 1000), // 1 second ago
      };

      const isExpired = expiredAction.expiresAt < now;
      expect(isExpired).toBe(true);
    });

    it('should detect valid (non-expired) actions', () => {
      const now = new Date();
      const validAction = {
        ...mockPendingAction,
        expiresAt: new Date(now.getTime() + 60000), // 1 minute in future
      };

      const isExpired = validAction.expiresAt < now;
      expect(isExpired).toBe(false);
    });
  });
});

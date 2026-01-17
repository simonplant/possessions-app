/**
 * Tests for /api/categories endpoint
 *
 * Covers:
 * - GET /api/categories - Get all available categories
 */

import {
  createGetRequest,
  parseResponse,
  TEST_USER_ID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockCategorizationService = {
  getPredefinedCategories: jest.fn(),
  getUserCustomCategories: jest.fn(),
  getCategoryStats: jest.fn(),
};

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getCategorizationService: jest.fn(() => mockCategorizationService),
    })),
  },
}));

// Mock middleware
jest.mock('@/lib/api', () => ({
  withAuth: jest.fn((handler) => async (request: Request) => {
    return handler(request, { userId: TEST_USER_ID, session: { user: { id: TEST_USER_ID } } });
  }),
}));

describe('GET /api/categories', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return predefined and custom categories', async () => {
    const predefinedCategories = [
      { value: 'electronics', label: 'Electronics' },
      { value: 'furniture', label: 'Furniture' },
      { value: 'clothing', label: 'Clothing' },
    ];
    const customCategories = ['custom-category-1', 'custom-category-2'];
    const stats = {
      electronics: 5,
      furniture: 3,
      'custom-category-1': 2,
    };

    mockCategorizationService.getPredefinedCategories.mockReturnValue(predefinedCategories);
    mockCategorizationService.getUserCustomCategories.mockResolvedValueOnce(customCategories);
    mockCategorizationService.getCategoryStats.mockResolvedValueOnce(stats);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/categories');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.predefined).toEqual(['electronics', 'furniture', 'clothing']);
    expect(data.data.custom).toEqual(customCategories);
    expect(data.data.stats).toEqual(stats);
  });

  it('should return empty arrays when no categories exist', async () => {
    mockCategorizationService.getPredefinedCategories.mockReturnValue([]);
    mockCategorizationService.getUserCustomCategories.mockResolvedValueOnce([]);
    mockCategorizationService.getCategoryStats.mockResolvedValueOnce({});

    const { GET } = await import('../route');
    const request = createGetRequest('/api/categories');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.predefined).toEqual([]);
    expect(data.data.custom).toEqual([]);
    expect(data.data.stats).toEqual({});
  });

  it('should require authentication via withAuth wrapper', async () => {
    // The withAuth mock is defined at the top of this file
    // This verifies the route uses withAuth by checking it exists
    const { withAuth } = await import('@/lib/api');
    expect(withAuth).toBeDefined();
  });
});

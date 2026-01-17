/**
 * Tests for /api/items/[id]/history endpoint
 *
 * Covers:
 * - GET /api/items/[id]/history - Get item history with pagination
 * - Query parameter validation
 * - Ownership verification
 */

import { NextResponse } from 'next/server';
import {
  createGetRequest,
  createMockItem,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_ITEM_ID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getItem: jest.fn(),
  getItemHistoryPaginated: jest.fn(),
};

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getInventoryService: jest.fn(() => mockInventoryService),
    })),
  },
}));

// Mock middleware
jest.mock('@/lib/api', () => ({
  withAuth: jest.fn((handler) => async (request: Request, context?: { params?: Promise<unknown> }) => {
    const params = context?.params ? await context.params : undefined;
    return handler(request, { userId: TEST_USER_ID, session: { user: { id: TEST_USER_ID } } }, params);
  }),
  verifyOwnershipExplicit: jest.fn((resource, resourceUserId, currentUserId, resourceName = 'Resource') => {
    if (!resource) {
      return {
        success: false,
        response: NextResponse.json({ error: `${resourceName} not found` }, { status: 404 }),
      };
    }
    if (resourceUserId !== currentUserId) {
      return {
        success: false,
        response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
      };
    }
    return { success: true, resource };
  }),
  ApiError: {
    badRequest: (message = 'Bad request') =>
      NextResponse.json({ error: message }, { status: 400 }),
    notFound: (resource = 'Resource') =>
      NextResponse.json({ error: `${resource} not found` }, { status: 404 }),
    forbidden: (message = 'Forbidden') =>
      NextResponse.json({ error: message }, { status: 403 }),
  },
}));

describe('GET /api/items/[id]/history', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return item history for owner', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const mockHistory = {
      events: [
        { id: '1', eventType: 'CREATED', timestamp: new Date() },
        { id: '2', eventType: 'MOVED', timestamp: new Date() },
      ],
      total: 2,
      limit: 20,
      offset: 0,
      hasMore: false,
    };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getItemHistoryPaginated.mockResolvedValueOnce(mockHistory);

    const { GET } = await import('../route');
    const request = createGetRequest(`/api/items/${TEST_ITEM_ID}/history`);
    const response = await GET(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data).toHaveLength(2);
    expect(data.meta).toEqual({
      total: 2,
      limit: 20,
      offset: 0,
      hasMore: false,
    });
  });

  it('should support pagination parameters', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const mockHistory = {
      events: [],
      total: 50,
      limit: 10,
      offset: 20,
      hasMore: true,
    };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getItemHistoryPaginated.mockResolvedValueOnce(mockHistory);

    const { GET } = await import('../route');
    const request = createGetRequest(`/api/items/${TEST_ITEM_ID}/history`, {
      limit: '10',
      offset: '20',
    });
    const response = await GET(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockInventoryService.getItemHistoryPaginated).toHaveBeenCalledWith(
      TEST_ITEM_ID,
      expect.objectContaining({ limit: 10, offset: 20 })
    );
  });

  it('should return 404 for non-existent item', async () => {
    mockInventoryService.getItem.mockResolvedValueOnce(null);

    const { GET } = await import('../route');
    const request = createGetRequest(`/api/items/${NONEXISTENT_UUID}/history`);
    const response = await GET(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });

  it('should return 403 for item owned by another user', async () => {
    const otherUserItem = createMockItem({ id: TEST_ITEM_ID, userId: OTHER_USER_ID });
    mockInventoryService.getItem.mockResolvedValueOnce(otherUserItem);

    const { GET } = await import('../route');
    const request = createGetRequest(`/api/items/${TEST_ITEM_ID}/history`);
    const response = await GET(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(403);
    expect(data.error).toBe('Forbidden');
  });
});

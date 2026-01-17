/**
 * Tests for /api/items/[id]/sold endpoint
 *
 * Covers:
 * - POST /api/items/[id]/sold - Mark a listed item as sold
 * - Input validation (soldPrice)
 * - Ownership verification
 */

import { NextResponse } from 'next/server';
import {
  createPostRequest,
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
  markItemSold: jest.fn(),
};

jest.mock('@/db/client', () => ({
  db: {},
}));

jest.mock('@/services/inventory', () => ({
  InventoryService: jest.fn(() => mockInventoryService),
}));

// Mock middleware
jest.mock('@/lib/api', () => ({
  withAuth: jest.fn((handler) => async (request: Request, context?: { params?: Promise<unknown> }) => {
    const params = context?.params ? await context.params : undefined;
    return handler(request, { userId: TEST_USER_ID, session: { user: { id: TEST_USER_ID } } }, params);
  }),
  parseJsonBody: jest.fn(async <T>(request: Request) => {
    try {
      const data = await request.json();
      return { success: true, data: data as T };
    } catch {
      return {
        success: false,
        response: NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }),
      };
    }
  }),
  verifyOwnership: jest.fn((resource, resourceUserId, currentUserId, resourceName = 'Resource') => {
    if (!resource || resourceUserId !== currentUserId) {
      return {
        success: false,
        response: NextResponse.json({ error: `${resourceName} not found` }, { status: 404 }),
      };
    }
    return { success: true, resource };
  }),
  ApiError: {
    badRequest: (message = 'Bad request') =>
      NextResponse.json({ error: message }, { status: 400 }),
  },
}));

describe('POST /api/items/[id]/sold', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should mark item as sold', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'LISTED' });
    const soldItem = { ...mockItem, state: 'SOLD' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.markItemSold.mockResolvedValueOnce(soldItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/sold`, {
      soldPrice: 150.00,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toBe('Item sold for $150');
    expect(mockInventoryService.markItemSold).toHaveBeenCalledWith({
      itemId: TEST_ITEM_ID,
      soldPrice: 150.00,
      actorId: TEST_USER_ID,
      notes: undefined,
    });
  });

  it('should mark item as sold with notes', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'LISTED' });
    const soldItem = { ...mockItem, state: 'SOLD' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.markItemSold.mockResolvedValueOnce(soldItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/sold`, {
      soldPrice: 75,
      notes: 'Sold via Facebook Marketplace',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    expect(mockInventoryService.markItemSold).toHaveBeenCalledWith(
      expect.objectContaining({ notes: 'Sold via Facebook Marketplace' })
    );
  });

  it('should return 400 when soldPrice is missing', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/sold`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('soldPrice must be a non-negative number');
  });

  it('should return 400 when soldPrice is negative', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/sold`, {
      soldPrice: -50,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('soldPrice must be a non-negative number');
  });

  it('should return 400 when soldPrice is not a number', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/sold`, {
      soldPrice: 'fifty',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('soldPrice must be a non-negative number');
  });

  it('should return 404 for non-existent item', async () => {
    mockInventoryService.getItem.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${NONEXISTENT_UUID}/sold`, {
      soldPrice: 100,
    });
    const response = await POST(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });

  it('should return 404 for item owned by another user', async () => {
    const otherUserItem = createMockItem({ id: TEST_ITEM_ID, userId: OTHER_USER_ID });
    mockInventoryService.getItem.mockResolvedValueOnce(otherUserItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/sold`, {
      soldPrice: 100,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });
});

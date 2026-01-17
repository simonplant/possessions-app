/**
 * Tests for /api/items/[id]/list endpoint
 *
 * Covers:
 * - POST /api/items/[id]/list - List an item for sale
 * - Input validation (platform, price, listingUrl)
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
  listItem: jest.fn(),
};

jest.mock('@/db/client', () => ({
  db: {},
}));

jest.mock('@/services/inventory', () => ({
  InventoryService: jest.fn(() => mockInventoryService),
}));

jest.mock('@/lib/url-validation', () => ({
  validateListingUrl: jest.fn((url: string) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return { valid: true };
    }
    return { valid: false, error: 'Invalid URL format' };
  }),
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

describe('POST /api/items/[id]/list', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should list item for sale', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const listedItem = { ...mockItem, state: 'LISTED' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.listItem.mockResolvedValueOnce(listedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/list`, {
      platform: 'eBay',
      price: 99.99,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toBe('Item listed on eBay for $99.99');
    expect(mockInventoryService.listItem).toHaveBeenCalledWith({
      itemId: TEST_ITEM_ID,
      platform: 'eBay',
      price: 99.99,
      listingUrl: undefined,
      actorId: TEST_USER_ID,
      notes: undefined,
    });
  });

  it('should list item with listing URL', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const listedItem = { ...mockItem, state: 'LISTED' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.listItem.mockResolvedValueOnce(listedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/list`, {
      platform: 'Craigslist',
      price: 50,
      listingUrl: 'https://craigslist.org/listing/123',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockInventoryService.listItem).toHaveBeenCalledWith(
      expect.objectContaining({ listingUrl: 'https://craigslist.org/listing/123' })
    );
  });

  it('should return 400 when platform is missing', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/list`, {
      price: 50,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('platform is required');
  });

  it('should return 400 when price is missing', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/list`, {
      platform: 'eBay',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('price must be a non-negative number');
  });

  it('should return 400 when price is negative', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/list`, {
      platform: 'eBay',
      price: -10,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('price must be a non-negative number');
  });

  it('should return 400 for invalid listing URL', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/list`, {
      platform: 'eBay',
      price: 50,
      listingUrl: 'not-a-valid-url',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('Invalid URL format');
  });

  it('should return 404 for non-existent item', async () => {
    // Reset module to ensure fresh import with clean mock state
    jest.resetModules();

    // Re-setup mocks after reset
    jest.doMock('@/db/client', () => ({ db: {} }));
    jest.doMock('@/services/inventory', () => ({
      InventoryService: jest.fn(() => ({
        getItem: jest.fn().mockResolvedValue(null),
        listItem: jest.fn(),
      })),
    }));
    jest.doMock('@/lib/url-validation', () => ({
      validateListingUrl: jest.fn(() => ({ valid: true })),
    }));
    jest.doMock('@/lib/api', () => ({
      withAuth: jest.fn((handler) => async (request: Request, context?: { params?: Promise<unknown> }) => {
        const params = context?.params ? await context.params : undefined;
        return handler(request, { userId: TEST_USER_ID, session: { user: { id: TEST_USER_ID } } }, params);
      }),
      parseJsonBody: jest.fn(async <T>(request: Request) => {
        const data = await request.json();
        return { success: true, data: data as T };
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

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${NONEXISTENT_UUID}/list`, {
      platform: 'eBay',
      price: 50,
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
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/list`, {
      platform: 'eBay',
      price: 50,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });
});

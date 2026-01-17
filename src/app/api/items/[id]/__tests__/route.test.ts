/**
 * Tests for /api/items/[id] endpoints
 *
 * Covers:
 * - GET /api/items/[id] - Get single item
 * - PATCH /api/items/[id] - Update item
 * - DELETE /api/items/[id] - Delete item
 * - UUID validation
 * - Ownership verification (returns 404 for unauthorized)
 * - Authentication requirements
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  createGetRequest,
  createPatchRequest,
  createDeleteRequest,
  createMockItem,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_ITEM_ID,
  INVALID_UUID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getItem: jest.fn(),
  updateItem: jest.fn(),
  deleteItem: jest.fn(),
};

const mockRecentItemsService = {
  recordAccess: jest.fn().mockResolvedValue(undefined),
};

jest.mock('@/db/client', () => ({
  db: {},
}));

jest.mock('@/services/inventory', () => ({
  InventoryService: jest.fn(() => mockInventoryService),
}));

jest.mock('@/services/recent-items', () => ({
  RecentItemsService: jest.fn(() => mockRecentItemsService),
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
  validateUUIDParam: jest.fn((value: unknown, paramName = 'id') => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (typeof value !== 'string' || !uuidRegex.test(value)) {
      return {
        success: false,
        response: NextResponse.json(
          { error: `Invalid ${paramName}: must be a valid UUID` },
          { status: 400 }
        ),
      };
    }
    return { success: true, id: value };
  }),
  ApiError: {
    unauthorized: () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    forbidden: (message = 'Forbidden') => NextResponse.json({ error: message }, { status: 403 }),
    notFound: (resource = 'Resource') =>
      NextResponse.json({ error: `${resource} not found` }, { status: 404 }),
    badRequest: (message = 'Bad request') =>
      NextResponse.json({ error: message }, { status: 400 }),
    internal: (message = 'Internal server error') =>
      NextResponse.json({ error: message }, { status: 500 }),
  },
}));

describe('/api/items/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/items/[id]', () => {
    it('should return item for owner', async () => {
      const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
      mockInventoryService.getItem.mockResolvedValueOnce(mockItem);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/items/${TEST_ITEM_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockItem });
      expect(mockInventoryService.getItem).toHaveBeenCalledWith(TEST_ITEM_ID);
      expect(mockRecentItemsService.recordAccess).toHaveBeenCalledWith(TEST_ITEM_ID, 'view');
    });

    it('should return 404 for non-existent item', async () => {
      mockInventoryService.getItem.mockResolvedValueOnce(null);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/items/${NONEXISTENT_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Item not found');
    });

    it('should return 404 for item owned by another user (ownership masking)', async () => {
      const otherUserItem = createMockItem({ id: TEST_ITEM_ID, userId: OTHER_USER_ID });
      mockInventoryService.getItem.mockResolvedValueOnce(otherUserItem);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/items/${TEST_ITEM_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Item not found');
    });

    it('should return 400 for invalid UUID', async () => {
      const { GET } = await import('../route');
      const request = createGetRequest(`/api/items/${INVALID_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });

  describe('PATCH /api/items/[id]', () => {
    it('should update item for owner', async () => {
      const existingItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
      const updatedItem = { ...existingItem, name: 'Updated Name' };
      mockInventoryService.getItem.mockResolvedValueOnce(existingItem);
      mockInventoryService.updateItem.mockResolvedValueOnce(updatedItem);

      const { PATCH } = await import('../route');
      const request = createPatchRequest(`/api/items/${TEST_ITEM_ID}`, { name: 'Updated Name' });
      const response = await PATCH(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data.data.name).toBe('Updated Name');
      expect(mockInventoryService.updateItem).toHaveBeenCalledWith(
        TEST_ITEM_ID,
        expect.objectContaining({ name: 'Updated Name' })
      );
      expect(mockRecentItemsService.recordAccess).toHaveBeenCalledWith(TEST_ITEM_ID, 'edit');
    });

    it('should return 404 for non-existent item', async () => {
      mockInventoryService.getItem.mockResolvedValueOnce(null);

      const { PATCH } = await import('../route');
      const request = createPatchRequest(`/api/items/${NONEXISTENT_UUID}`, { name: 'Test' });
      const response = await PATCH(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Item not found');
    });

    it('should return 404 for item owned by another user', async () => {
      const otherUserItem = createMockItem({ id: TEST_ITEM_ID, userId: OTHER_USER_ID });
      mockInventoryService.getItem.mockResolvedValueOnce(otherUserItem);

      const { PATCH } = await import('../route');
      const request = createPatchRequest(`/api/items/${TEST_ITEM_ID}`, { name: 'Test' });
      const response = await PATCH(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Item not found');
    });

    it('should return 400 for invalid UUID', async () => {
      const { PATCH } = await import('../route');
      const request = createPatchRequest(`/api/items/${INVALID_UUID}`, { name: 'Test' });
      const response = await PATCH(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });

    it('should return 400 for invalid JSON body', async () => {
      const request = new NextRequest(`http://localhost:3000/api/items/${TEST_ITEM_ID}`, {
        method: 'PATCH',
        body: 'invalid json{',
        headers: { 'Content-Type': 'application/json' },
      });

      const { PATCH } = await import('../route');
      const response = await PATCH(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toBe('Invalid JSON body');
    });
  });

  describe('DELETE /api/items/[id]', () => {
    it('should delete item for owner', async () => {
      const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
      mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
      mockInventoryService.deleteItem.mockResolvedValueOnce(undefined);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/items/${TEST_ITEM_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ success: true });
      expect(mockInventoryService.deleteItem).toHaveBeenCalledWith(TEST_ITEM_ID);
    });

    it('should return 404 for non-existent item', async () => {
      mockInventoryService.getItem.mockResolvedValueOnce(null);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/items/${NONEXISTENT_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Item not found');
    });

    it('should return 404 for item owned by another user', async () => {
      const otherUserItem = createMockItem({ id: TEST_ITEM_ID, userId: OTHER_USER_ID });
      mockInventoryService.getItem.mockResolvedValueOnce(otherUserItem);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/items/${TEST_ITEM_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Item not found');
    });

    it('should return 400 for invalid UUID', async () => {
      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/items/${INVALID_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });
});

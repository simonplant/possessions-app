/**
 * Tests for /api/items/[id]/return endpoint
 *
 * Covers:
 * - POST /api/items/[id]/return - Return a loaned item
 * - Ownership verification
 * - Location updates on return
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  createPostRequest,
  createMockItem,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_ITEM_ID,
  TEST_BUILDING_ID,
  TEST_LOCATION_ID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getItem: jest.fn(),
  returnItem: jest.fn(),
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
}));

describe('POST /api/items/[id]/return', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return a loaned item', async () => {
    const loanedItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'LOANED' });
    const returnedItem = { ...loanedItem, state: 'ACTIVE', loanedTo: null };

    mockInventoryService.getItem.mockResolvedValueOnce(loanedItem);
    mockInventoryService.returnItem.mockResolvedValueOnce(returnedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/return`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toBe('Item returned successfully');
    expect(mockInventoryService.returnItem).toHaveBeenCalledWith({
      itemId: TEST_ITEM_ID,
      actorId: TEST_USER_ID,
      toBuildingId: undefined,
      toLocationId: undefined,
      notes: undefined,
    });
  });

  it('should return item to specific building', async () => {
    const loanedItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'LOANED' });
    const returnedItem = { ...loanedItem, state: 'ACTIVE', currentBuildingId: TEST_BUILDING_ID };

    mockInventoryService.getItem.mockResolvedValueOnce(loanedItem);
    mockInventoryService.returnItem.mockResolvedValueOnce(returnedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/return`, {
      toBuildingId: TEST_BUILDING_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockInventoryService.returnItem).toHaveBeenCalledWith(
      expect.objectContaining({
        toBuildingId: TEST_BUILDING_ID,
      })
    );
  });

  it('should return item to specific location', async () => {
    const loanedItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'LOANED' });
    const returnedItem = { ...loanedItem, state: 'ACTIVE', currentLocationId: TEST_LOCATION_ID };

    mockInventoryService.getItem.mockResolvedValueOnce(loanedItem);
    mockInventoryService.returnItem.mockResolvedValueOnce(returnedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/return`, {
      toLocationId: TEST_LOCATION_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockInventoryService.returnItem).toHaveBeenCalledWith(
      expect.objectContaining({
        toLocationId: TEST_LOCATION_ID,
      })
    );
  });

  it('should return item with notes', async () => {
    const loanedItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'LOANED' });
    const returnedItem = { ...loanedItem, state: 'ACTIVE' };

    mockInventoryService.getItem.mockResolvedValueOnce(loanedItem);
    mockInventoryService.returnItem.mockResolvedValueOnce(returnedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/return`, {
      notes: 'Returned in good condition',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    expect(mockInventoryService.returnItem).toHaveBeenCalledWith(
      expect.objectContaining({
        notes: 'Returned in good condition',
      })
    );
  });

  it('should return 404 for non-existent item', async () => {
    mockInventoryService.getItem.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/return`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });

  it('should return 404 for item owned by another user', async () => {
    const otherUserItem = createMockItem({ id: TEST_ITEM_ID, userId: OTHER_USER_ID, state: 'LOANED' });
    mockInventoryService.getItem.mockResolvedValueOnce(otherUserItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/return`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });

  it('should handle invalid JSON body', async () => {
    const request = new NextRequest(`http://localhost:3000/api/items/${TEST_ITEM_ID}/return`, {
      method: 'POST',
      body: 'invalid json{',
      headers: { 'Content-Type': 'application/json' },
    });

    const { POST } = await import('../route');
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('Invalid JSON body');
  });
});

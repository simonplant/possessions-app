/**
 * Tests for /api/items/[id]/verify endpoint
 *
 * Covers:
 * - POST /api/items/[id]/verify - Record verification event
 * - Status validation (confirmed, moved, not_found, details_wrong)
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
  TEST_BUILDING_ID,
  TEST_LOCATION_ID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getItem: jest.fn(),
};

const mockDataCurrencyService = {
  recordVerification: jest.fn(),
};

jest.mock('@/db/client', () => ({
  db: {},
}));

jest.mock('@/services/inventory', () => ({
  InventoryService: jest.fn(() => mockInventoryService),
}));

jest.mock('@/services/data-currency', () => ({
  DataCurrencyService: jest.fn(() => mockDataCurrencyService),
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
    notFound: (resource = 'Resource') =>
      NextResponse.json({ error: `${resource} not found` }, { status: 404 }),
  },
}));

describe('POST /api/items/[id]/verify', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should record confirmed verification', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const verifiedItem = { ...mockItem, lastVerifiedAt: new Date() };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockDataCurrencyService.recordVerification.mockResolvedValueOnce(verifiedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/verify`, {
      status: 'confirmed',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toContain('confirmed');
    expect(mockDataCurrencyService.recordVerification).toHaveBeenCalledWith({
      itemId: TEST_ITEM_ID,
      actorId: TEST_USER_ID,
      status: 'confirmed',
      newLocationId: undefined,
      newBuildingId: undefined,
      evidencePhotoUrl: undefined,
      notes: undefined,
    });
  });

  it('should record moved verification with new location', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const verifiedItem = { ...mockItem, currentLocationId: TEST_LOCATION_ID };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockDataCurrencyService.recordVerification.mockResolvedValueOnce(verifiedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/verify`, {
      status: 'moved',
      newLocationId: TEST_LOCATION_ID,
      newBuildingId: TEST_BUILDING_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toContain('moved');
    expect(mockDataCurrencyService.recordVerification).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'moved',
        newLocationId: TEST_LOCATION_ID,
        newBuildingId: TEST_BUILDING_ID,
      })
    );
  });

  it('should record not_found verification', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const verifiedItem = { ...mockItem, state: 'UNKNOWN' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockDataCurrencyService.recordVerification.mockResolvedValueOnce(verifiedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/verify`, {
      status: 'not_found',
      notes: 'Looked everywhere',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toContain('not_found');
    expect(mockDataCurrencyService.recordVerification).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'not_found',
        notes: 'Looked everywhere',
      })
    );
  });

  it('should record details_wrong verification', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const verifiedItem = { ...mockItem };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockDataCurrencyService.recordVerification.mockResolvedValueOnce(verifiedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/verify`, {
      status: 'details_wrong',
      notes: 'Description was incorrect',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toContain('details_wrong');
  });

  it('should reject invalid status', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/verify`, {
      status: 'invalid_status',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toContain('Invalid status');
  });

  it('should require status field', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/verify`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toContain('Invalid status');
  });

  it('should return 404 for non-existent item', async () => {
    mockInventoryService.getItem.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/verify`, {
      status: 'confirmed',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });

  it('should return 404 for item owned by another user', async () => {
    const otherUserItem = createMockItem({ id: TEST_ITEM_ID, userId: OTHER_USER_ID });
    mockInventoryService.getItem.mockResolvedValueOnce(otherUserItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/verify`, {
      status: 'confirmed',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });

  it('should include evidence photo URL', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const verifiedItem = { ...mockItem };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockDataCurrencyService.recordVerification.mockResolvedValueOnce(verifiedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/verify`, {
      status: 'confirmed',
      evidencePhotoUrl: 'https://example.com/photo.jpg',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    expect(mockDataCurrencyService.recordVerification).toHaveBeenCalledWith(
      expect.objectContaining({
        evidencePhotoUrl: 'https://example.com/photo.jpg',
      })
    );
  });
});

/**
 * Tests for /api/items/[id]/donate endpoint
 *
 * Covers:
 * - POST /api/items/[id]/donate - Donate an item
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
  donateItem: jest.fn(),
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
      return { success: false, data: {} };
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

describe('POST /api/items/[id]/donate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should donate item for owner', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const donatedItem = { ...mockItem, state: 'DONATED' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.donateItem.mockResolvedValueOnce(donatedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/donate`, {
      recipient: 'Local charity',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toBe('Item donated to Local charity');
    expect(mockInventoryService.donateItem).toHaveBeenCalledWith({
      itemId: TEST_ITEM_ID,
      recipient: 'Local charity',
      actorId: TEST_USER_ID,
      notes: undefined,
    });
  });

  it('should donate item without recipient', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const donatedItem = { ...mockItem, state: 'DONATED' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.donateItem.mockResolvedValueOnce(donatedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/donate`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toBe('Item donated');
  });

  it('should donate item with notes', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const donatedItem = { ...mockItem, state: 'DONATED' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.donateItem.mockResolvedValueOnce(donatedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/donate`, {
      recipient: 'Goodwill',
      notes: 'Dropped off at main location',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    expect(mockInventoryService.donateItem).toHaveBeenCalledWith(
      expect.objectContaining({ notes: 'Dropped off at main location' })
    );
  });

  it('should return 404 for non-existent item', async () => {
    mockInventoryService.getItem.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${NONEXISTENT_UUID}/donate`, {});
    const response = await POST(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });

  it('should return 404 for item owned by another user', async () => {
    const otherUserItem = createMockItem({ id: TEST_ITEM_ID, userId: OTHER_USER_ID });
    mockInventoryService.getItem.mockResolvedValueOnce(otherUserItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/donate`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });
});

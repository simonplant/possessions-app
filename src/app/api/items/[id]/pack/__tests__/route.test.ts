/**
 * Tests for /api/items/[id]/pack endpoint
 *
 * Covers:
 * - POST /api/items/[id]/pack - Pack item into container
 * - Container ownership validation
 * - Sealed container prevention
 * - Item state validation
 * - Successful pack operation
 */

import { NextResponse } from 'next/server';
import {
  createPostRequest,
  createMockItem,
  createMockContainer,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_ITEM_ID,
  TEST_CONTAINER_ID,
  TEST_LOCATION_ID,
  TEST_AREA_ID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getItem: jest.fn(),
  getContainer: jest.fn(),
  moveItem: jest.fn(),
  changeItemState: jest.fn(),
  updateContainer: jest.fn(),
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
    forbidden: (message = 'Forbidden') =>
      NextResponse.json({ error: message }, { status: 403 }),
    notFound: (resource = 'Resource') =>
      NextResponse.json({ error: `${resource} not found` }, { status: 404 }),
  },
}));

describe('POST /api/items/[id]/pack', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should pack item into container successfully', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'ACTIVE' });
    const mockContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
      name: 'Moving Box 1',
      isSealed: false,
      isPacked: false,
      currentLocationId: TEST_LOCATION_ID,
      currentAreaId: TEST_AREA_ID,
    });
    const packedItem = { ...mockItem, currentContainerId: TEST_CONTAINER_ID, state: 'PACKED' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getContainer.mockResolvedValueOnce(mockContainer);
    mockInventoryService.moveItem.mockResolvedValueOnce({ ...mockItem, currentContainerId: TEST_CONTAINER_ID });
    mockInventoryService.changeItemState.mockResolvedValueOnce(packedItem);
    mockInventoryService.updateContainer.mockResolvedValueOnce({ ...mockContainer, isPacked: true });

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/pack`, {
      containerId: TEST_CONTAINER_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toBe('Item packed successfully');
    expect(data.data.item.state).toBe('PACKED');
    expect(data.data.container.id).toBe(TEST_CONTAINER_ID);

    // Verify moveItem was called
    expect(mockInventoryService.moveItem).toHaveBeenCalledWith({
      itemId: TEST_ITEM_ID,
      toContainerId: TEST_CONTAINER_ID,
      toLocationId: TEST_LOCATION_ID,
      toAreaId: TEST_AREA_ID,
      actorId: TEST_USER_ID,
      notes: expect.stringContaining('Packed into'),
    });

    // Verify changeItemState was called
    expect(mockInventoryService.changeItemState).toHaveBeenCalledWith({
      itemId: TEST_ITEM_ID,
      newState: 'PACKED',
      actorId: TEST_USER_ID,
      notes: expect.stringContaining('container'),
    });
  });

  it('should require containerId', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/pack`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toContain('containerId is required');
  });

  it('should return 404 for non-existent item', async () => {
    mockInventoryService.getItem.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/pack`, {
      containerId: TEST_CONTAINER_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });

  it('should prevent packing into container owned by another user', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'ACTIVE' });
    const otherUserContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: OTHER_USER_ID,
    });

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getContainer.mockResolvedValueOnce(otherUserContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/pack`, {
      containerId: TEST_CONTAINER_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(403);
    expect(data.error).toContain('Cannot pack item into a container you do not own');
  });

  it('should prevent packing into sealed container', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'ACTIVE' });
    const sealedContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
      isSealed: true,
    });

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getContainer.mockResolvedValueOnce(sealedContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/pack`, {
      containerId: TEST_CONTAINER_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toContain('Cannot pack items into a sealed container');
  });

  it('should prevent packing item in invalid state (LOANED)', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'LOANED' });
    const mockContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
      isSealed: false,
    });

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getContainer.mockResolvedValueOnce(mockContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/pack`, {
      containerId: TEST_CONTAINER_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toContain('Cannot pack item in state: LOANED');
  });

  it('should allow packing DRAFT items', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'DRAFT' });
    const mockContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
      name: 'Box 1',
      isSealed: false,
    });
    const packedItem = { ...mockItem, state: 'PACKED' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getContainer.mockResolvedValueOnce(mockContainer);
    mockInventoryService.moveItem.mockResolvedValueOnce({ ...mockItem, currentContainerId: TEST_CONTAINER_ID });
    mockInventoryService.changeItemState.mockResolvedValueOnce(packedItem);
    mockInventoryService.updateContainer.mockResolvedValueOnce({ ...mockContainer, isPacked: true });

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/pack`, {
      containerId: TEST_CONTAINER_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.item.state).toBe('PACKED');
  });

  it('should allow packing STORED items', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'STORED' });
    const mockContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
      name: 'Box 1',
      isSealed: false,
    });
    const packedItem = { ...mockItem, state: 'PACKED' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getContainer.mockResolvedValueOnce(mockContainer);
    mockInventoryService.moveItem.mockResolvedValueOnce({ ...mockItem, currentContainerId: TEST_CONTAINER_ID });
    mockInventoryService.changeItemState.mockResolvedValueOnce(packedItem);
    mockInventoryService.updateContainer.mockResolvedValueOnce({ ...mockContainer, isPacked: true });

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/pack`, {
      containerId: TEST_CONTAINER_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.item.state).toBe('PACKED');
  });

  it('should return 403 for non-existent container', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'ACTIVE' });

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getContainer.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/pack`, {
      containerId: TEST_CONTAINER_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(403);
    expect(data.error).toContain('Cannot pack item into a container you do not own');
  });

  it('should not update container isPacked if already true', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID, state: 'ACTIVE' });
    const mockContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
      name: 'Box 1',
      isSealed: false,
      isPacked: true, // Already packed
    });
    const packedItem = { ...mockItem, state: 'PACKED' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getContainer.mockResolvedValueOnce(mockContainer);
    mockInventoryService.moveItem.mockResolvedValueOnce({ ...mockItem, currentContainerId: TEST_CONTAINER_ID });
    mockInventoryService.changeItemState.mockResolvedValueOnce(packedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/pack`, {
      containerId: TEST_CONTAINER_ID,
    });
    await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    // Should not call updateContainer since isPacked is already true
    expect(mockInventoryService.updateContainer).not.toHaveBeenCalled();
  });
});

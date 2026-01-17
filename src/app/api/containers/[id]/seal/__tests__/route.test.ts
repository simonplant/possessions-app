/**
 * Tests for /api/containers/[id]/seal endpoint
 *
 * Covers:
 * - POST /api/containers/[id]/seal - Seal a container
 * - Ownership verification
 * - Optional photo URL
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  createPostRequest,
  createMockContainer,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_CONTAINER_ID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getContainer: jest.fn(),
  sealContainer: jest.fn(),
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
}));

describe('POST /api/containers/[id]/seal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should seal container for owner', async () => {
    const existingContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
      isSealed: false,
    });
    const sealedContainer = { ...existingContainer, isSealed: true };

    mockInventoryService.getContainer.mockResolvedValueOnce(existingContainer);
    mockInventoryService.sealContainer.mockResolvedValueOnce(sealedContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${TEST_CONTAINER_ID}/seal`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.isSealed).toBe(true);
    expect(mockInventoryService.sealContainer).toHaveBeenCalledWith(TEST_CONTAINER_ID, undefined);
  });

  it('should seal container with external photo URL', async () => {
    const existingContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
      isSealed: false,
    });
    const sealedContainer = { ...existingContainer, isSealed: true };

    mockInventoryService.getContainer.mockResolvedValueOnce(existingContainer);
    mockInventoryService.sealContainer.mockResolvedValueOnce(sealedContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${TEST_CONTAINER_ID}/seal`, {
      externalPhotoUrl: 'https://example.com/seal-photo.jpg',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

    const { status } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockInventoryService.sealContainer).toHaveBeenCalledWith(
      TEST_CONTAINER_ID,
      'https://example.com/seal-photo.jpg'
    );
  });

  it('should handle request without body', async () => {
    const existingContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
    });
    const sealedContainer = { ...existingContainer, isSealed: true };

    mockInventoryService.getContainer.mockResolvedValueOnce(existingContainer);
    mockInventoryService.sealContainer.mockResolvedValueOnce(sealedContainer);

    // Create request without JSON body
    const request = new NextRequest(`http://localhost:3000/api/containers/${TEST_CONTAINER_ID}/seal`, {
      method: 'POST',
    });

    const { POST } = await import('../route');
    const response = await POST(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

    const { status } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockInventoryService.sealContainer).toHaveBeenCalledWith(TEST_CONTAINER_ID, undefined);
  });

  it('should return 404 for non-existent container', async () => {
    mockInventoryService.getContainer.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${NONEXISTENT_UUID}/seal`, {});
    const response = await POST(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Container not found');
  });

  it('should return 403 for container owned by another user', async () => {
    const otherUserContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: OTHER_USER_ID,
    });
    mockInventoryService.getContainer.mockResolvedValueOnce(otherUserContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${TEST_CONTAINER_ID}/seal`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(403);
    expect(data.error).toBe('Forbidden');
  });
});

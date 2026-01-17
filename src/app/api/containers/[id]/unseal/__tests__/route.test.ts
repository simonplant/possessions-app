/**
 * Tests for /api/containers/[id]/unseal endpoint
 *
 * Covers:
 * - POST /api/containers/[id]/unseal - Unseal a container
 * - Ownership verification
 */

import { NextResponse } from 'next/server';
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
  unsealContainer: jest.fn(),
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

describe('POST /api/containers/[id]/unseal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should unseal container for owner', async () => {
    const existingContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
      isSealed: true,
    });
    const unsealedContainer = { ...existingContainer, isSealed: false };

    mockInventoryService.getContainer.mockResolvedValueOnce(existingContainer);
    mockInventoryService.unsealContainer.mockResolvedValueOnce(unsealedContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${TEST_CONTAINER_ID}/unseal`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.isSealed).toBe(false);
    expect(mockInventoryService.unsealContainer).toHaveBeenCalledWith(TEST_CONTAINER_ID);
  });

  it('should return 404 for non-existent container', async () => {
    mockInventoryService.getContainer.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${NONEXISTENT_UUID}/unseal`, {});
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
    const request = createPostRequest(`/api/containers/${TEST_CONTAINER_ID}/unseal`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(403);
    expect(data.error).toBe('Forbidden');
  });
});

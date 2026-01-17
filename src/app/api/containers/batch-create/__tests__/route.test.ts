/**
 * Tests for /api/containers/batch-create endpoint
 *
 * Covers:
 * - POST /api/containers/batch-create - Create container with items
 * - Vision-based item detection
 * - Bulk operation limits
 * - Input validation
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  createPostRequest,
  createMockContainer,
  createMockItem,
  parseResponse,
  TEST_USER_ID,
  TEST_BUILDING_ID,
  TEST_LOCATION_ID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  createContainer: jest.fn(),
  createItemWithHistory: jest.fn(),
};

const mockVisionService = {
  analyzeContainerContents: jest.fn(),
};

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getInventoryService: jest.fn(() => mockInventoryService),
      getVisionService: jest.fn(() => mockVisionService),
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
  ApiError: {
    badRequest: (message = 'Bad request') =>
      NextResponse.json({ error: message }, { status: 400 }),
  },
}));

describe('POST /api/containers/batch-create', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should create container with provided items', async () => {
    const newContainer = createMockContainer({
      name: 'Kitchen Box',
      type: 'box',
    });
    const newItems = [
      createMockItem({ name: 'Toaster' }),
      createMockItem({ name: 'Blender' }),
    ];

    mockInventoryService.createContainer.mockResolvedValueOnce(newContainer);
    mockInventoryService.createItemWithHistory
      .mockResolvedValueOnce(newItems[0])
      .mockResolvedValueOnce(newItems[1]);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/containers/batch-create', {
      containerName: 'Kitchen Box',
      containerType: 'box',
      buildingId: TEST_BUILDING_ID,
      locationId: TEST_LOCATION_ID,
      items: [
        { name: 'Toaster', category: 'appliances' },
        { name: 'Blender', category: 'appliances' },
      ],
    });
    const response = await POST(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(201);
    expect(data.data.container).toEqual(newContainer);
    expect(data.data.detectedCount).toBe(2);
    expect(data.data.createdCount).toBe(2);
    expect(mockInventoryService.createContainer).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: TEST_USER_ID,
        name: 'Kitchen Box',
        type: 'box',
        isPacked: true,
      })
    );
  });

  it('should analyze image when no items provided', async () => {
    const detectedItems = [
      { name: 'Book', category: 'books' },
      { name: 'Magazine', category: 'books' },
    ];
    const newContainer = createMockContainer({ name: 'Books Box' });
    const newItems = [
      createMockItem({ name: 'Book' }),
      createMockItem({ name: 'Magazine' }),
    ];

    mockVisionService.analyzeContainerContents.mockResolvedValueOnce(detectedItems);
    mockInventoryService.createContainer.mockResolvedValueOnce(newContainer);
    mockInventoryService.createItemWithHistory
      .mockResolvedValueOnce(newItems[0])
      .mockResolvedValueOnce(newItems[1]);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/containers/batch-create', {
      containerName: 'Books Box',
      containerType: 'box',
      imageData: 'base64-image-data',
    });
    const response = await POST(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(201);
    expect(data.data.detectedCount).toBe(2);
    expect(mockVisionService.analyzeContainerContents).toHaveBeenCalledWith(
      'base64-image-data',
      'image/jpeg',
      expect.any(Object)
    );
  });

  it('should return 400 when no items detected or provided', async () => {
    mockVisionService.analyzeContainerContents.mockResolvedValueOnce([]);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/containers/batch-create', {
      containerName: 'Empty Box',
      imageData: 'base64-unclear-image',
    });
    const response = await POST(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toContain('No items detected');
  });

  it('should return 400 when no items and no image provided', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest('/api/containers/batch-create', {
      containerName: 'Empty Box',
    });
    const response = await POST(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toContain('No items detected');
  });

  it('should enforce bulk operation limit', async () => {
    // Create 1001 items to exceed limit
    const tooManyItems = Array.from({ length: 1001 }, (_, i) => ({
      name: `Item ${i}`,
    }));

    const { POST } = await import('../route');
    const request = createPostRequest('/api/containers/batch-create', {
      containerName: 'Huge Box',
      items: tooManyItems,
    });
    const response = await POST(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toContain('limited to 1000 items');
  });

  it('should use default container name when not provided', async () => {
    const newContainer = createMockContainer({});
    mockInventoryService.createContainer.mockResolvedValueOnce(newContainer);
    mockInventoryService.createItemWithHistory.mockResolvedValueOnce(createMockItem());

    const { POST } = await import('../route');
    const request = createPostRequest('/api/containers/batch-create', {
      items: [{ name: 'Test Item' }],
    });
    const response = await POST(request);

    const { status } = await parseResponse(response);
    expect(status).toBe(201);
    expect(mockInventoryService.createContainer).toHaveBeenCalledWith(
      expect.objectContaining({
        name: expect.stringContaining('Container'),
      })
    );
  });

  it('should set items state to PACKED', async () => {
    const newContainer = createMockContainer({});
    const newItem = createMockItem({ state: 'PACKED' });
    mockInventoryService.createContainer.mockResolvedValueOnce(newContainer);
    mockInventoryService.createItemWithHistory.mockResolvedValueOnce(newItem);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/containers/batch-create', {
      items: [{ name: 'Packed Item' }],
    });
    const response = await POST(request);

    expect(mockInventoryService.createItemWithHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        itemData: expect.objectContaining({
          state: 'PACKED',
        }),
      })
    );
  });

  it('should reject invalid JSON body', async () => {
    const request = new NextRequest('http://localhost:3000/api/containers/batch-create', {
      method: 'POST',
      body: 'invalid json{',
      headers: { 'Content-Type': 'application/json' },
    });

    const { POST } = await import('../route');
    const response = await POST(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('Invalid JSON body');
  });
});

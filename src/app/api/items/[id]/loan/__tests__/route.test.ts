/**
 * Tests for /api/items/[id]/loan endpoint
 *
 * Covers:
 * - POST /api/items/[id]/loan - Loan item to someone
 * - loanedTo validation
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
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getItem: jest.fn(),
  loanItem: jest.fn(),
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
    notFound: (resource = 'Resource') =>
      NextResponse.json({ error: `${resource} not found` }, { status: 404 }),
  },
}));

describe('POST /api/items/[id]/loan', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should loan item to someone', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const loanedItem = { ...mockItem, state: 'LOANED', loanedTo: 'John Doe' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.loanItem.mockResolvedValueOnce(loanedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/loan`, {
      loanedTo: 'John Doe',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toContain('John Doe');
    expect(mockInventoryService.loanItem).toHaveBeenCalledWith({
      itemId: TEST_ITEM_ID,
      loanedTo: 'John Doe',
      expectedReturnDate: undefined,
      actorId: TEST_USER_ID,
      notes: undefined,
    });
  });

  it('should loan item with expected return date', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const loanedItem = { ...mockItem, state: 'LOANED', loanedTo: 'Jane Doe' };
    const returnDate = '2026-02-01';

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.loanItem.mockResolvedValueOnce(loanedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/loan`, {
      loanedTo: 'Jane Doe',
      expectedReturnDate: returnDate,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockInventoryService.loanItem).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedReturnDate: returnDate,
      })
    );
  });

  it('should loan item with notes', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const loanedItem = { ...mockItem, state: 'LOANED' };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.loanItem.mockResolvedValueOnce(loanedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/loan`, {
      loanedTo: 'Bob',
      notes: 'Return before the party',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    expect(mockInventoryService.loanItem).toHaveBeenCalledWith(
      expect.objectContaining({
        notes: 'Return before the party',
      })
    );
  });

  it('should require loanedTo field', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/loan`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('loanedTo is required');
  });

  it('should reject non-string loanedTo', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/loan`, {
      loanedTo: 123,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('loanedTo is required');
  });

  it('should return 404 for non-existent item', async () => {
    mockInventoryService.getItem.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/loan`, {
      loanedTo: 'Someone',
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
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/loan`, {
      loanedTo: 'Someone',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });
});

/**
 * Tests for /api/sync/conflicts endpoint
 * L2-001: Sync conflict resolution - Handle merge conflicts
 *
 * Covers:
 * - POST /api/sync/conflicts - Resolve a sync conflict
 * - Input validation
 * - Resolution recording in history
 * - Entity updates
 */

import { NextRequest, NextResponse } from 'next/server';

// Test constants
const TEST_USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const TEST_ITEM_ID = '550e8400-e29b-41d4-a716-446655440099';
const TEST_CONTAINER_ID = '550e8400-e29b-41d4-a716-446655440088';

// Mock dependencies
const mockInventoryService = {
  updateItem: jest.fn(),
  updateContainer: jest.fn(),
  updateLocation: jest.fn(),
  updateBuilding: jest.fn(),
};

const mockHistoryService = {
  recordEvent: jest.fn(),
};

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getInventoryService: jest.fn(() => mockInventoryService),
      getHistoryService: jest.fn(() => mockHistoryService),
    })),
  },
}));

jest.mock('@/lib/api/middleware', () => ({
  withAuth: jest.fn((handler) => async (request: Request) => {
    return handler(request, { userId: TEST_USER_ID, session: { user: { id: TEST_USER_ID } } });
  }),
  ApiError: {
    unauthorized: () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    badRequest: (message = 'Bad request', fields?: string[]) =>
      NextResponse.json({ error: message, ...(fields && { fields }) }, { status: 400 }),
    internal: (message = 'Internal server error') =>
      NextResponse.json({ error: message }, { status: 500 }),
  },
}));

jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
}));

// Import after mocking
import { POST } from '../route';

function createRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/sync/conflicts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/sync/conflicts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockInventoryService.updateItem.mockResolvedValue({ id: TEST_ITEM_ID });
    mockInventoryService.updateContainer.mockResolvedValue({ id: TEST_CONTAINER_ID });
    mockHistoryService.recordEvent.mockResolvedValue({ id: 'history-1' });
  });

  describe('POST /api/sync/conflicts', () => {
    const validItemConflict = {
      entityType: 'item',
      entityId: TEST_ITEM_ID,
      resolution: 'local',
      localVersion: {
        name: 'Local Coffee Maker',
        description: 'Kitchen appliance',
        category: 'Appliances',
      },
      cloudVersion: {
        name: 'Cloud Coffee Machine',
        description: 'Updated description',
        category: 'Kitchen',
      },
      localTimestamp: '2026-01-17T10:00:00.000Z',
      cloudTimestamp: '2026-01-17T11:00:00.000Z',
    };

    describe('Validation', () => {
      it('rejects invalid entity type', async () => {
        const request = createRequest({
          ...validItemConflict,
          entityType: 'invalid',
        });

        const response = await POST(request);
        const data = await response.json();

        expect(response.status).toBe(400);
        expect(data.error).toBe('Invalid request body');
      });

      it('rejects invalid resolution', async () => {
        const request = createRequest({
          ...validItemConflict,
          resolution: 'merge',
        });

        const response = await POST(request);
        const data = await response.json();

        expect(response.status).toBe(400);
        expect(data.error).toBe('Invalid request body');
      });

      it('rejects invalid UUID for entityId', async () => {
        const request = createRequest({
          ...validItemConflict,
          entityId: 'not-a-uuid',
        });

        const response = await POST(request);
        const data = await response.json();

        expect(response.status).toBe(400);
        expect(data.error).toBe('Invalid request body');
      });

      it('rejects missing required fields', async () => {
        const request = createRequest({
          entityType: 'item',
          // Missing other required fields
        });

        const response = await POST(request);

        expect(response.status).toBe(400);
      });
    });

    describe('Item Resolution', () => {
      it('resolves item conflict with local version', async () => {
        const request = createRequest(validItemConflict);

        const response = await POST(request);
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data.success).toBe(true);
        expect(data.resolution).toBe('local');
        expect(mockInventoryService.updateItem).toHaveBeenCalledWith(
          TEST_ITEM_ID,
          expect.objectContaining({
            name: 'Local Coffee Maker',
            description: 'Kitchen appliance',
            category: 'Appliances',
          })
        );
      });

      it('resolves item conflict with cloud version', async () => {
        const request = createRequest({
          ...validItemConflict,
          resolution: 'cloud',
        });

        const response = await POST(request);
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data.success).toBe(true);
        expect(data.resolution).toBe('cloud');
        expect(mockInventoryService.updateItem).toHaveBeenCalledWith(
          TEST_ITEM_ID,
          expect.objectContaining({
            name: 'Cloud Coffee Machine',
            description: 'Updated description',
            category: 'Kitchen',
          })
        );
      });
    });

    describe('Container Resolution', () => {
      it('resolves container conflict with local version', async () => {
        const request = createRequest({
          entityType: 'container',
          entityId: TEST_CONTAINER_ID,
          resolution: 'local',
          localVersion: {
            name: 'Storage Box A',
            description: 'In garage',
            containerType: 'box',
          },
          cloudVersion: {
            name: 'Storage Box Alpha',
            description: 'In basement',
            containerType: 'box',
          },
          localTimestamp: '2026-01-17T10:00:00.000Z',
          cloudTimestamp: '2026-01-17T11:00:00.000Z',
        });

        const response = await POST(request);
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data.success).toBe(true);
        expect(mockInventoryService.updateContainer).toHaveBeenCalledWith(
          TEST_CONTAINER_ID,
          expect.objectContaining({
            name: 'Storage Box A',
            description: 'In garage',
          })
        );
      });
    });

    describe('History Logging', () => {
      it('logs conflict resolution in history for items', async () => {
        const request = createRequest(validItemConflict);

        await POST(request);

        expect(mockHistoryService.recordEvent).toHaveBeenCalledWith({
          itemId: TEST_ITEM_ID,
          eventType: 'updated',
          actorId: TEST_USER_ID,
          metadata: expect.objectContaining({
            source: 'conflict_resolution',
            resolution: 'local',
            localTimestamp: validItemConflict.localTimestamp,
            cloudTimestamp: validItemConflict.cloudTimestamp,
          }),
        });
      });

      it('includes resolution metadata', async () => {
        const request = createRequest(validItemConflict);

        await POST(request);

        expect(mockHistoryService.recordEvent).toHaveBeenCalledWith(
          expect.objectContaining({
            metadata: expect.objectContaining({
              source: 'conflict_resolution',
            }),
          })
        );
      });
    });

    describe('Response Format', () => {
      it('returns success with resolution details', async () => {
        const request = createRequest(validItemConflict);

        const response = await POST(request);
        const data = await response.json();

        expect(data).toEqual({
          success: true,
          message: 'Conflict resolved using local version',
          entityType: 'item',
          entityId: TEST_ITEM_ID,
          resolution: 'local',
        });
      });
    });

    describe('Error Handling', () => {
      it('handles update failure gracefully', async () => {
        mockInventoryService.updateItem.mockRejectedValueOnce(new Error('Database error'));

        const request = createRequest(validItemConflict);

        const response = await POST(request);
        const data = await response.json();

        expect(response.status).toBe(500);
        expect(data.error).toBe('Failed to resolve conflict');
      });
    });
  });
});

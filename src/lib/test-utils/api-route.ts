/**
 * API Route Test Utilities
 *
 * Helpers for testing Next.js API routes with mocked middleware and services
 */

import { NextRequest } from 'next/server';

// Test user IDs
export const TEST_USER_ID = 'test-user-123';
export const OTHER_USER_ID = 'other-user-456';

// Test UUIDs for resources
export const TEST_ITEM_ID = '550e8400-e29b-41d4-a716-446655440001';
export const TEST_BUILDING_ID = '550e8400-e29b-41d4-a716-446655440002';
export const TEST_CONTAINER_ID = '550e8400-e29b-41d4-a716-446655440003';
export const TEST_LOCATION_ID = '550e8400-e29b-41d4-a716-446655440004';
export const INVALID_UUID = 'not-a-valid-uuid';
export const NONEXISTENT_UUID = '550e8400-e29b-41d4-a716-446655440999';

/**
 * Create a mock NextRequest for testing API routes
 */
export function createMockRequest(
  method: string,
  url: string,
  options?: {
    body?: Record<string, unknown>;
    headers?: Record<string, string>;
    searchParams?: Record<string, string>;
  }
): NextRequest {
  const fullUrl = new URL(url, 'http://localhost:3000');

  if (options?.searchParams) {
    Object.entries(options.searchParams).forEach(([key, value]) => {
      fullUrl.searchParams.set(key, value);
    });
  }

  const headers = new Headers(options?.headers);
  if (options?.body && ['POST', 'PUT', 'PATCH'].includes(method)) {
    headers.set('Content-Type', 'application/json');
  }

  const request = new NextRequest(fullUrl, {
    method,
    headers,
    body: options?.body ? JSON.stringify(options.body) : undefined,
  });

  return request;
}

/**
 * Create a GET request
 */
export function createGetRequest(
  url: string,
  searchParams?: Record<string, string>
): NextRequest {
  return createMockRequest('GET', url, { searchParams });
}

/**
 * Create a POST request
 */
export function createPostRequest(
  url: string,
  body: Record<string, unknown>
): NextRequest {
  return createMockRequest('POST', url, { body });
}

/**
 * Create a PUT request
 */
export function createPutRequest(
  url: string,
  body: Record<string, unknown>
): NextRequest {
  return createMockRequest('PUT', url, { body });
}

/**
 * Create a PATCH request
 */
export function createPatchRequest(
  url: string,
  body: Record<string, unknown>
): NextRequest {
  return createMockRequest('PATCH', url, { body });
}

/**
 * Create a DELETE request
 */
export function createDeleteRequest(url: string): NextRequest {
  return createMockRequest('DELETE', url);
}

/**
 * Helper to parse JSON response
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyResponse = any;

export async function parseResponse<T = AnyResponse>(
  response: Response
): Promise<{ status: number; data: T }> {
  const data = await response.json();
  return { status: response.status, data };
}

// Fixed timestamp for consistent test assertions
const TEST_TIMESTAMP = '2026-01-15T12:00:00.000Z';

/**
 * Mock item data for testing
 */
export function createMockItem(overrides?: Record<string, unknown>) {
  return {
    id: TEST_ITEM_ID,
    userId: TEST_USER_ID,
    name: 'Test Item',
    description: 'A test item',
    state: 'ACTIVE',
    category: 'electronics',
    currentBuildingId: TEST_BUILDING_ID,
    currentLocationId: TEST_LOCATION_ID,
    currentContainerId: null,
    photoUrl: null,
    purchasePrice: null,
    purchaseDate: null,
    createdAt: TEST_TIMESTAMP,
    updatedAt: TEST_TIMESTAMP,
    ...overrides,
  };
}

/**
 * Mock building data for testing
 */
export function createMockBuilding(overrides?: Record<string, unknown>) {
  return {
    id: TEST_BUILDING_ID,
    userId: TEST_USER_ID,
    name: 'Test Building',
    type: 'home',
    address: '123 Test St',
    notes: null,
    monthlyCost: null,
    costStartDate: null,
    facilityName: null,
    unitNumber: null,
    accessCode: null,
    createdAt: TEST_TIMESTAMP,
    updatedAt: TEST_TIMESTAMP,
    items: [],
    containers: [],
    locations: [],
    ...overrides,
  };
}

/**
 * Mock container data for testing
 */
export function createMockContainer(overrides?: Record<string, unknown>) {
  return {
    id: TEST_CONTAINER_ID,
    userId: TEST_USER_ID,
    name: 'Test Container',
    type: 'box',
    description: null,
    label: null,
    externalId: null,
    currentBuildingId: TEST_BUILDING_ID,
    currentLocationId: TEST_LOCATION_ID,
    isSealed: false,
    isPacked: false,
    createdAt: TEST_TIMESTAMP,
    updatedAt: TEST_TIMESTAMP,
    items: [],
    ...overrides,
  };
}

/**
 * Mock location data for testing
 */
export function createMockLocation(overrides?: Record<string, unknown>) {
  return {
    id: TEST_LOCATION_ID,
    buildingId: TEST_BUILDING_ID,
    name: 'Test Location',
    type: 'room',
    description: null,
    floor: null,
    createdAt: TEST_TIMESTAMP,
    updatedAt: TEST_TIMESTAMP,
    building: {
      id: TEST_BUILDING_ID,
      userId: TEST_USER_ID,
    },
    ...overrides,
  };
}

/**
 * Create mock auth middleware that returns authenticated user
 */
export function createAuthenticatedMock(userId: string = TEST_USER_ID) {
  return jest.fn((handler) => async (request: Request, context?: { params?: Promise<unknown> }) => {
    const params = context?.params ? await context.params : undefined;
    return handler(request, { userId, session: { user: { id: userId } } }, params);
  });
}

/**
 * Create mock auth middleware that returns 401 (unauthenticated)
 */
export function createUnauthenticatedMock() {
  return jest.fn(() => async () => {
    const { NextResponse } = await import('next/server');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  });
}

/**
 * Create mock parseJsonBody that returns the body
 */
export function createParseJsonBodyMock() {
  return jest.fn(async <T>(request: Request) => {
    try {
      const data = await request.json();
      return { success: true, data: data as T };
    } catch {
      const { NextResponse } = await import('next/server');
      return {
        success: false,
        response: NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }),
      };
    }
  });
}

/**
 * Create mock verifyOwnership that checks user ID
 */
export function createVerifyOwnershipMock() {
  return jest.fn((resource, resourceUserId, currentUserId, resourceName = 'Resource') => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NextResponse } = require('next/server');
    if (!resource || resourceUserId !== currentUserId) {
      return {
        success: false,
        response: NextResponse.json({ error: `${resourceName} not found` }, { status: 404 }),
      };
    }
    return { success: true, resource };
  });
}

/**
 * Create mock verifyOwnershipExplicit that distinguishes 404 from 403
 */
export function createVerifyOwnershipExplicitMock() {
  return jest.fn((resource, resourceUserId, currentUserId, resourceName = 'Resource') => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NextResponse } = require('next/server');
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
  });
}

/**
 * Create mock validateUUIDParam
 */
export function createValidateUUIDParamMock() {
  return jest.fn((value: unknown, paramName = 'id') => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NextResponse } = require('next/server');
    // Simple UUID validation regex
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
  });
}

/**
 * Create ApiError mock object
 */
export function createApiErrorMock() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { NextResponse } = require('next/server');
  return {
    unauthorized: () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    forbidden: (message = 'Forbidden') => NextResponse.json({ error: message }, { status: 403 }),
    notFound: (resource = 'Resource') =>
      NextResponse.json({ error: `${resource} not found` }, { status: 404 }),
    badRequest: (message = 'Bad request', fields?: string[]) =>
      NextResponse.json({ error: message, ...(fields && { fields }) }, { status: 400 }),
    conflict: (message = 'Resource already exists', existingId?: string) =>
      NextResponse.json(
        { error: message, code: 'CONFLICT', ...(existingId && { existingId }) },
        { status: 409 }
      ),
    internal: (message = 'Internal server error') =>
      NextResponse.json({ error: message }, { status: 500 }),
  };
}

/**
 * Standard middleware mock for API route tests
 */
export function createStandardMiddlewareMock(userId: string = TEST_USER_ID) {
  return {
    withAuth: createAuthenticatedMock(userId),
    parseJsonBody: createParseJsonBodyMock(),
    verifyOwnership: createVerifyOwnershipMock(),
    verifyOwnershipExplicit: createVerifyOwnershipExplicitMock(),
    validateUUIDParam: createValidateUUIDParamMock(),
    ApiError: createApiErrorMock(),
  };
}

/**
 * Create a mock inventory service
 */
export function createMockInventoryService(overrides?: Record<string, jest.Mock>) {
  return {
    // Items
    getUserItems: jest.fn().mockResolvedValue([]),
    getUserItemCount: jest.fn().mockResolvedValue(0),
    getItem: jest.fn().mockResolvedValue(null),
    createItem: jest.fn().mockImplementation((data) => Promise.resolve({ id: TEST_ITEM_ID, ...data })),
    updateItem: jest.fn().mockImplementation((id, data) => Promise.resolve({ id, ...data })),
    deleteItem: jest.fn().mockResolvedValue(undefined),

    // Buildings
    getUserBuildings: jest.fn().mockResolvedValue([]),
    getUserBuildingCount: jest.fn().mockResolvedValue(0),
    getBuilding: jest.fn().mockResolvedValue(null),
    createBuilding: jest.fn().mockImplementation((data) => Promise.resolve({ id: TEST_BUILDING_ID, ...data })),
    updateBuilding: jest.fn().mockImplementation((id, data) => Promise.resolve({ id, ...data })),
    deleteBuilding: jest.fn().mockResolvedValue(undefined),

    // Containers
    getUserContainers: jest.fn().mockResolvedValue([]),
    getContainer: jest.fn().mockResolvedValue(null),
    createContainer: jest.fn().mockImplementation((data) => Promise.resolve({ id: TEST_CONTAINER_ID, ...data })),
    updateContainer: jest.fn().mockImplementation((id, data) => Promise.resolve({ id, ...data })),
    deleteContainer: jest.fn().mockResolvedValue(undefined),

    // Locations
    getLocation: jest.fn().mockResolvedValue(null),
    createLocation: jest.fn().mockImplementation((data) => Promise.resolve({ id: TEST_LOCATION_ID, ...data })),
    updateLocation: jest.fn().mockImplementation((id, data) => Promise.resolve({ id, ...data })),
    deleteLocation: jest.fn().mockResolvedValue(undefined),
    getBuildingLocations: jest.fn().mockResolvedValue([]),

    ...overrides,
  };
}

/**
 * Create a mock stripe service
 */
export function createMockStripeService(overrides?: Record<string, jest.Mock>) {
  return {
    checkTierLimit: jest.fn().mockResolvedValue({ allowed: true, limit: 100, tier: 'free' }),
    ...overrides,
  };
}

/**
 * Create a mock ServiceFactory that returns the provided services
 */
export function createMockServiceFactory(services: {
  inventoryService?: ReturnType<typeof createMockInventoryService>;
  stripeService?: ReturnType<typeof createMockStripeService>;
}) {
  return {
    getInstance: jest.fn(() => ({
      getInventoryService: jest.fn(() => services.inventoryService || createMockInventoryService()),
      getStripeService: jest.fn(() => services.stripeService || createMockStripeService()),
    })),
  };
}

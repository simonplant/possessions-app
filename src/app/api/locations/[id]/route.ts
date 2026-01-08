import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// Helper to verify location ownership via property
function verifyLocationOwnership<T extends { property?: { userId: string } | null }>(
  location: T | null | undefined,
  userId: string
) {
  if (!location) {
    return { success: false as const, response: ApiError.notFound('Location') };
  }
  if (location.property && location.property.userId !== userId) {
    return { success: false as const, response: ApiError.forbidden() };
  }
  return { success: true as const, resource: location };
}

// GET /api/locations/[id] - Get a specific location
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const location = await inventoryService.getLocation(params!.id);

  const ownership = verifyLocationOwnership(location, userId);
  if (!ownership.success) return ownership.response;

  return NextResponse.json({ data: ownership.resource });
});

// PUT /api/locations/[id] - Update a location
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  const location = await inventoryService.getLocation(params!.id);

  const ownership = verifyLocationOwnership(location, userId);
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const updated = await inventoryService.updateLocation(params!.id, {
    name: body.name as string | undefined,
    type: body.type as string | undefined,
    description: body.description as string | undefined,
    floor: body.floor as string | undefined,
  });

  return NextResponse.json({ data: updated });
});

// DELETE /api/locations/[id] - Delete a location
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const location = await inventoryService.getLocation(params!.id);

  const ownership = verifyLocationOwnership(location, userId);
  if (!ownership.success) return ownership.response;

  await inventoryService.deleteLocation(params!.id);
  return NextResponse.json({ message: 'Location deleted successfully' });
});

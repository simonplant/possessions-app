import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError, validateUUIDParam } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// Helper to verify area ownership via location
function verifyAreaOwnership<T extends { location?: { userId: string } | null }>(
  area: T | null | undefined,
  userId: string
) {
  if (!area) {
    return { success: false as const, response: ApiError.notFound('Area') };
  }
  if (area.location && area.location.userId !== userId) {
    return { success: false as const, response: ApiError.forbidden() };
  }
  return { success: true as const, resource: area };
}

// GET /api/areas/[id] - Get a specific area
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const area = await inventoryService.getArea(idResult.id);

  const ownership = verifyAreaOwnership(area, userId);
  if (!ownership.success) return ownership.response;

  return NextResponse.json({ data: ownership.resource });
});

// PUT /api/areas/[id] - Update an area
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const area = await inventoryService.getArea(idResult.id);

  const ownership = verifyAreaOwnership(area, userId);
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const updated = await inventoryService.updateArea(idResult.id, {
    name: body.name as string | undefined,
    type: body.type as string | undefined,
    description: body.description as string | undefined,
    floor: body.floor as string | undefined,
  });

  return NextResponse.json({ data: updated });
});

// DELETE /api/areas/[id] - Delete an area
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const area = await inventoryService.getArea(idResult.id);

  const ownership = verifyAreaOwnership(area, userId);
  if (!ownership.success) return ownership.response;

  await inventoryService.deleteArea(idResult.id);
  return NextResponse.json({ message: 'Area deleted successfully' });
});

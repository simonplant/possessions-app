import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody, ApiError, validateUUIDParam } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// GET /api/locations/[id] - Get a specific location
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const location = await inventoryService.getLocation(idResult.id);

  const ownership = verifyOwnershipExplicit(location, location?.userId, userId, 'Location');
  if (!ownership.success) return ownership.response;

  return NextResponse.json({ data: ownership.resource });
});

// PUT /api/locations/[id] - Update a location
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const location = await inventoryService.getLocation(idResult.id);

  const ownership = verifyOwnershipExplicit(location, location?.userId, userId, 'Location');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const updated = await inventoryService.updateLocation(idResult.id, {
    name: body.name as string | undefined,
    type: body.type as string | undefined,
    address: body.address as string | undefined,
    notes: body.notes as string | undefined,
    monthlyCost: body.monthlyCost as string | undefined,
    costStartDate: body.costStartDate as string | undefined,
    // Storage unit specific fields (A3-001)
    facilityName: body.facilityName as string | undefined,
    unitNumber: body.unitNumber as string | undefined,
    accessCode: body.accessCode as string | undefined,
  });

  return NextResponse.json({ data: updated });
});

// DELETE /api/locations/[id] - Delete a location
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const location = await inventoryService.getLocation(idResult.id);

  const ownership = verifyOwnershipExplicit(location, location?.userId, userId, 'Location');
  if (!ownership.success) return ownership.response;

  const verifiedLocation = ownership.resource;

  // Prevent deletion if location has items (data integrity protection)
  if (verifiedLocation.items && verifiedLocation.items.length > 0) {
    return ApiError.badRequest(
      `Cannot delete location with ${verifiedLocation.items.length} item(s). Move or delete items first.`
    );
  }

  // Prevent deletion if location has containers
  if (verifiedLocation.containers && verifiedLocation.containers.length > 0) {
    return ApiError.badRequest(
      `Cannot delete location with ${verifiedLocation.containers.length} container(s). Move or delete containers first.`
    );
  }

  await inventoryService.deleteLocation(idResult.id);
  return NextResponse.json({ message: 'Location deleted successfully' });
});

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// GET /api/buildings/[id] - Get a specific building
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const building = await inventoryService.getBuilding(params!.id);

  const ownership = verifyOwnershipExplicit(building, building?.userId, userId, 'Building');
  if (!ownership.success) return ownership.response;

  return NextResponse.json({ data: ownership.resource });
});

// PUT /api/buildings/[id] - Update a building
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  const building = await inventoryService.getBuilding(params!.id);

  const ownership = verifyOwnershipExplicit(building, building?.userId, userId, 'Building');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const updated = await inventoryService.updateBuilding(params!.id, {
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

// DELETE /api/buildings/[id] - Delete a building
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const building = await inventoryService.getBuilding(params!.id);

  const ownership = verifyOwnershipExplicit(building, building?.userId, userId, 'Building');
  if (!ownership.success) return ownership.response;

  const verifiedBuilding = ownership.resource;

  // Prevent deletion if building has items (data integrity protection)
  if (verifiedBuilding.items && verifiedBuilding.items.length > 0) {
    return ApiError.badRequest(
      `Cannot delete building with ${verifiedBuilding.items.length} item(s). Move or delete items first.`
    );
  }

  // Prevent deletion if building has containers
  if (verifiedBuilding.containers && verifiedBuilding.containers.length > 0) {
    return ApiError.badRequest(
      `Cannot delete building with ${verifiedBuilding.containers.length} container(s). Move or delete containers first.`
    );
  }

  await inventoryService.deleteBuilding(params!.id);
  return NextResponse.json({ message: 'Building deleted successfully' });
});

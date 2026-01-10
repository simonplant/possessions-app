import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// GET /api/buildings/[id]/locations - Get all locations for a building
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const building = await inventoryService.getBuilding(params!.id);

  const ownership = verifyOwnershipExplicit(building, building?.userId, userId, 'Building');
  if (!ownership.success) return ownership.response;

  const locations = await inventoryService.getBuildingLocations(params!.id);
  return NextResponse.json({ data: locations });
});

// POST /api/buildings/[id]/locations - Create a new location
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const building = await inventoryService.getBuilding(params!.id);

  const ownership = verifyOwnershipExplicit(building, building?.userId, userId, 'Building');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const location = await inventoryService.createLocation({
    buildingId: params!.id,
    name: body.name as string,
    type: body.type as string | undefined,
    description: body.description as string | undefined,
    floor: body.floor as string | undefined,
  });

  return NextResponse.json({ data: location }, { status: 201 });
});

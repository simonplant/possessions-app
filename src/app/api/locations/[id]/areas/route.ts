import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// GET /api/locations/[id]/areas - Get all areas for a location
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const location = await inventoryService.getLocation(params!.id);

  const ownership = verifyOwnershipExplicit(location, location?.userId, userId, 'Location');
  if (!ownership.success) return ownership.response;

  const areas = await inventoryService.getLocationAreas(params!.id);
  return NextResponse.json({ data: areas });
});

// POST /api/locations/[id]/areas - Create a new area
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const location = await inventoryService.getLocation(params!.id);

  const ownership = verifyOwnershipExplicit(location, location?.userId, userId, 'Location');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const area = await inventoryService.createArea({
    locationId: params!.id,
    name: body.name as string,
    type: body.type as string | undefined,
    description: body.description as string | undefined,
    floor: body.floor as string | undefined,
  });

  return NextResponse.json({ data: area }, { status: 201 });
});

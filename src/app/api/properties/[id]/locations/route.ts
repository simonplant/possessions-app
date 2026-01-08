import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// GET /api/properties/[id]/locations - Get all locations for a property
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const property = await inventoryService.getProperty(params!.id);

  const ownership = verifyOwnershipExplicit(property, property?.userId, userId, 'Property');
  if (!ownership.success) return ownership.response;

  const locations = await inventoryService.getPropertyLocations(params!.id);
  return NextResponse.json({ data: locations });
});

// POST /api/properties/[id]/locations - Create a new location
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const property = await inventoryService.getProperty(params!.id);

  const ownership = verifyOwnershipExplicit(property, property?.userId, userId, 'Property');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const location = await inventoryService.createLocation({
    propertyId: params!.id,
    name: body.name as string,
    type: body.type as string | undefined,
    description: body.description as string | undefined,
    floor: body.floor as string | undefined,
  });

  return NextResponse.json({ data: location }, { status: 201 });
});

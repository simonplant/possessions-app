import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// GET /api/properties/[id] - Get a specific property
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const property = await inventoryService.getProperty(params!.id);

  const ownership = verifyOwnershipExplicit(property, property?.userId, userId, 'Property');
  if (!ownership.success) return ownership.response;

  return NextResponse.json({ data: ownership.resource });
});

// PUT /api/properties/[id] - Update a property
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  const property = await inventoryService.getProperty(params!.id);

  const ownership = verifyOwnershipExplicit(property, property?.userId, userId, 'Property');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const updated = await inventoryService.updateProperty(params!.id, {
    name: body.name as string | undefined,
    type: body.type as string | undefined,
    address: body.address as string | undefined,
    notes: body.notes as string | undefined,
    monthlyCost: body.monthlyCost as string | undefined,
    costStartDate: body.costStartDate as string | undefined,
  });

  return NextResponse.json({ data: updated });
});

// DELETE /api/properties/[id] - Delete a property
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const property = await inventoryService.getProperty(params!.id);

  const ownership = verifyOwnershipExplicit(property, property?.userId, userId, 'Property');
  if (!ownership.success) return ownership.response;

  const verifiedProperty = ownership.resource;

  // Prevent deletion if property has items (data integrity protection)
  if (verifiedProperty.items && verifiedProperty.items.length > 0) {
    return ApiError.badRequest(
      `Cannot delete property with ${verifiedProperty.items.length} item(s). Move or delete items first.`
    );
  }

  // Prevent deletion if property has containers
  if (verifiedProperty.containers && verifiedProperty.containers.length > 0) {
    return ApiError.badRequest(
      `Cannot delete property with ${verifiedProperty.containers.length} container(s). Move or delete containers first.`
    );
  }

  await inventoryService.deleteProperty(params!.id);
  return NextResponse.json({ message: 'Property deleted successfully' });
});

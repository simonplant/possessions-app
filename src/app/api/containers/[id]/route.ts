import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody, ApiError, validateUUIDParam } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// GET /api/containers/[id] - Get a specific container
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const container = await inventoryService.getContainer(idResult.id);

  const ownership = verifyOwnershipExplicit(container, container?.userId, userId, 'Container');
  if (!ownership.success) return ownership.response;

  return NextResponse.json({ data: ownership.resource });
});

// PUT /api/containers/[id] - Update a container
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const container = await inventoryService.getContainer(idResult.id);

  const ownership = verifyOwnershipExplicit(container, container?.userId, userId, 'Container');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const updated = await inventoryService.updateContainer(idResult.id, {
    name: body.name as string | undefined,
    type: body.type as string | undefined,
    description: body.description as string | undefined,
    currentBuildingId: body.currentBuildingId as string | undefined,
    currentLocationId: body.currentLocationId as string | undefined,
    label: body.label as string | undefined,
    externalId: body.externalId as string | undefined,
    isSealed: body.isSealed as boolean | undefined,
    isPacked: body.isPacked as boolean | undefined,
  });

  return NextResponse.json({ data: updated });
});

// DELETE /api/containers/[id] - Delete a container
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const container = await inventoryService.getContainer(idResult.id);

  const ownership = verifyOwnershipExplicit(container, container?.userId, userId, 'Container');
  if (!ownership.success) return ownership.response;

  const verifiedContainer = ownership.resource;

  // Prevent deletion if container has items (data integrity protection)
  if (verifiedContainer.items && verifiedContainer.items.length > 0) {
    return ApiError.badRequest(
      `Cannot delete container with ${verifiedContainer.items.length} item(s). Move or delete items first.`
    );
  }

  await inventoryService.deleteContainer(idResult.id);
  return NextResponse.json({ message: 'Container deleted successfully' });
});

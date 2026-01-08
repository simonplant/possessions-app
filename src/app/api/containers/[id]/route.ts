import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// GET /api/containers/[id] - Get a specific container
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const container = await inventoryService.getContainer(params!.id);

  const ownership = verifyOwnershipExplicit(container, container?.userId, userId, 'Container');
  if (!ownership.success) return ownership.response;

  return NextResponse.json({ data: ownership.resource });
});

// PUT /api/containers/[id] - Update a container
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  const container = await inventoryService.getContainer(params!.id);

  const ownership = verifyOwnershipExplicit(container, container?.userId, userId, 'Container');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const updated = await inventoryService.updateContainer(params!.id, {
    name: body.name as string | undefined,
    type: body.type as string | undefined,
    description: body.description as string | undefined,
    currentPropertyId: body.currentPropertyId as string | undefined,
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
  const container = await inventoryService.getContainer(params!.id);

  const ownership = verifyOwnershipExplicit(container, container?.userId, userId, 'Container');
  if (!ownership.success) return ownership.response;

  await inventoryService.deleteContainer(params!.id);
  return NextResponse.json({ message: 'Container deleted successfully' });
});

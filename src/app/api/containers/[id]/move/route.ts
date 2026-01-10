import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// POST /api/containers/[id]/move - Move a container to a new location
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const existing = await inventoryService.getContainer(params!.id);

  const ownership = verifyOwnershipExplicit(existing, existing?.userId, userId, 'Container');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const container = await inventoryService.moveContainer({
    containerId: params!.id,
    toBuildingId: body.toBuildingId as string | undefined,
    toLocationId: body.toLocationId as string | undefined,
    actorId: userId,
    evidencePhotoUrl: body.evidencePhotoUrl as string | undefined,
  });

  return NextResponse.json({ data: container });
});

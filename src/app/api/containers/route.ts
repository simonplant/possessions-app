import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// GET /api/containers - Get all containers for the current user
export const GET = withAuth(async (_request, { userId }) => {
  const containers = await inventoryService.getUserContainers(userId);
  return NextResponse.json({ data: containers });
});

// POST /api/containers - Create a new container
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const container = await inventoryService.createContainer({
    userId,
    name: body.name as string,
    type: body.type as string | undefined,
    description: body.description as string | undefined,
    currentBuildingId: body.currentBuildingId as string | undefined,
    currentLocationId: body.currentLocationId as string | undefined,
    label: body.label as string | undefined,
    externalId: body.externalId as string | undefined,
    isSealed: (body.isSealed as boolean) || false,
    isPacked: (body.isPacked as boolean) || false,
  });

  return NextResponse.json({ data: container }, { status: 201 });
});

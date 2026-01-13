import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// POST /api/containers/[id]/seal - Seal a container
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const existing = await inventoryService.getContainer(params!.id);

  const ownership = verifyOwnershipExplicit(existing, existing?.userId, userId, 'Container');
  if (!ownership.success) return ownership.response;

  // Parse optional external photo URL from request body
  let externalPhotoUrl: string | undefined;
  try {
    const body = await request.json();
    externalPhotoUrl = body.externalPhotoUrl;
  } catch {
    // No body provided, proceed without photo
  }

  const container = await inventoryService.sealContainer(params!.id, externalPhotoUrl);
  return NextResponse.json({ data: container });
});

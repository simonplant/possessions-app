import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const arrivalService = factory.getArrivalVerificationService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

/**
 * GET /api/moves/[id]/arrival - Get the arrival verification state for a project
 */
export const GET = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const state = await arrivalService.getArrivalState(params!.id, userId);

  if (!state) {
    return NextResponse.json({ error: 'Arrival state not found' }, { status: 404 });
  }

  return NextResponse.json({ data: state });
});

/**
 * POST /api/moves/[id]/arrival - Mark a container as arrived
 *
 * Body:
 * - containerId: string - ID of the container to mark as arrived
 */
export const POST = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{ containerId: string }>(request);
  if (!parsed.success) return parsed.response;

  const { containerId } = parsed.data;

  if (!containerId || typeof containerId !== 'string') {
    return NextResponse.json({ error: 'containerId is required' }, { status: 400 });
  }

  const result = await arrivalService.markContainerArrived(params!.id, containerId, userId);

  if (!result.success) {
    return NextResponse.json({ error: result.error || 'Failed to mark container as arrived' }, { status: 400 });
  }

  return NextResponse.json({ data: result.container });
});

/**
 * DELETE /api/moves/[id]/arrival - Cancel the arrival workflow
 */
export const DELETE = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const result = await arrivalService.cancelArrival(params!.id, userId);

  if (!result.success) {
    return NextResponse.json({ error: result.error || 'Failed to cancel arrival' }, { status: 400 });
  }

  return NextResponse.json({ success: true });
});

import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const loadingService = factory.getLoadingVerificationService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

/**
 * GET /api/moves/[id]/loading - Get the loading verification state for a project
 */
export const GET = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const state = await loadingService.getLoadingState(params!.id, userId);

  if (!state) {
    return NextResponse.json({ error: 'Loading state not found' }, { status: 404 });
  }

  return NextResponse.json({ data: state });
});

/**
 * POST /api/moves/[id]/loading - Mark a container as loaded
 *
 * Body:
 * - containerId: string - ID of the container to mark as loaded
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

  const result = await loadingService.markContainerLoaded(params!.id, containerId, userId);

  if (!result.success) {
    return NextResponse.json({ error: result.error || 'Failed to mark container as loaded' }, { status: 400 });
  }

  return NextResponse.json({ data: result.container });
});

/**
 * DELETE /api/moves/[id]/loading - Cancel the loading workflow
 */
export const DELETE = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const result = await loadingService.cancelLoading(params!.id, userId);

  if (!result.success) {
    return NextResponse.json({ error: result.error || 'Failed to cancel loading' }, { status: 400 });
  }

  return NextResponse.json({ success: true });
});

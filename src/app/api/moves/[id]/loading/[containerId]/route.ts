import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const loadingService = factory.getLoadingVerificationService();
const movingService = factory.getMovingService();

type RouteParams = { id: string; containerId: string };

/**
 * GET /api/moves/[id]/loading/[containerId] - Get container info from QR scan
 */
export const GET = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const result = await loadingService.getContainerByQRScan(params!.id, params!.containerId, userId);

  if (!result.found) {
    return NextResponse.json({ error: result.error || 'Container not found' }, { status: 404 });
  }

  return NextResponse.json({ data: result.container });
});

/**
 * PUT /api/moves/[id]/loading/[containerId] - Update container loading status
 *
 * Body:
 * - isLoaded: boolean - Whether the container is loaded
 */
export const PUT = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{ isLoaded: boolean }>(request);
  if (!parsed.success) return parsed.response;

  const { isLoaded } = parsed.data;

  if (typeof isLoaded !== 'boolean') {
    return NextResponse.json({ error: 'isLoaded must be a boolean' }, { status: 400 });
  }

  if (isLoaded) {
    const result = await loadingService.markContainerLoaded(params!.id, params!.containerId, userId);
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to mark container as loaded' }, { status: 400 });
    }
    return NextResponse.json({ data: result.container });
  } else {
    const result = await loadingService.unmarkContainerLoaded(params!.id, params!.containerId, userId);
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to unmark container' }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  }
});

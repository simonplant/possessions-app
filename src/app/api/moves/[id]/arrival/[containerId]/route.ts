import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const arrivalService = factory.getArrivalVerificationService();
const movingService = factory.getMovingService();

type RouteParams = { id: string; containerId: string };

/**
 * GET /api/moves/[id]/arrival/[containerId] - Get container info from QR scan
 */
export const GET = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const result = await arrivalService.getContainerByQRScan(params!.id, params!.containerId, userId);

  if (!result.found) {
    return NextResponse.json({ error: result.error || 'Container not found' }, { status: 404 });
  }

  return NextResponse.json({ data: result.container });
});

/**
 * PUT /api/moves/[id]/arrival/[containerId] - Update container arrival status
 *
 * Body:
 * - status: 'arrived' | 'pending' | 'missing' - The new status for the container
 */
export const PUT = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{ status: 'arrived' | 'pending' | 'missing' }>(request);
  if (!parsed.success) return parsed.response;

  const { status } = parsed.data;

  if (!status || !['arrived', 'pending', 'missing'].includes(status)) {
    return NextResponse.json({ error: 'status must be one of: arrived, pending, missing' }, { status: 400 });
  }

  if (status === 'arrived') {
    const result = await arrivalService.markContainerArrived(params!.id, params!.containerId, userId);
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to mark container as arrived' }, { status: 400 });
    }
    return NextResponse.json({ data: result.container });
  } else if (status === 'missing') {
    const result = await arrivalService.flagContainerMissing(params!.id, params!.containerId, userId);
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to flag container as missing' }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } else {
    // status === 'pending' - unflag missing or unmark arrived
    const unmarkResult = await arrivalService.unmarkContainerArrived(params!.id, params!.containerId, userId);
    const unflagResult = await arrivalService.unflagContainerMissing(params!.id, params!.containerId, userId);

    if (!unmarkResult.success && !unflagResult.success) {
      return NextResponse.json({ error: 'Failed to reset container status' }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  }
});

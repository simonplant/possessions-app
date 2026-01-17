import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const arrivalService = factory.getArrivalVerificationService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

/**
 * POST /api/moves/[id]/arrival/complete - Complete the arrival verification workflow
 *
 * Returns the arrival report with all arrived containers and discrepancies
 */
export const POST = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const result = await arrivalService.completeArrival(params!.id, userId);

  if (!result.success) {
    return NextResponse.json({ error: result.error || 'Failed to complete arrival' }, { status: 400 });
  }

  return NextResponse.json({ data: { report: result.report } });
});

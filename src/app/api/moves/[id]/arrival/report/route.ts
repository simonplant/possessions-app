import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const arrivalService = factory.getArrivalVerificationService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

/**
 * GET /api/moves/[id]/arrival/report - Get the arrival report for a project
 *
 * Returns the arrival report with loaded vs arrived comparison and discrepancies
 */
export const GET = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const report = await arrivalService.generateArrivalReport(params!.id, userId);

  if (!report) {
    return NextResponse.json({ error: 'Could not generate arrival report' }, { status: 404 });
  }

  return NextResponse.json({ data: report });
});

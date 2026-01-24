import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const packingPlanService = factory.getPackingPlanService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// GET /api/moves/[id]/packing-plan/progress - Get packing progress
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const progress = await packingPlanService.getPackingProgress(params!.id);

  return NextResponse.json({ data: progress });
});

// POST /api/moves/[id]/packing-plan/progress - Mark area complete/incomplete
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const body = await request.json();

  if (!body.areaId || typeof body.areaId !== 'string') {
    return NextResponse.json({ error: 'areaId is required' }, { status: 400 });
  }

  if (body.complete === true) {
    await packingPlanService.markAreaComplete(params!.id, body.areaId);
  } else if (body.complete === false) {
    await packingPlanService.markAreaIncomplete(params!.id, body.areaId);
  } else {
    return NextResponse.json(
      { error: 'complete must be true or false' },
      { status: 400 }
    );
  }

  const progress = await packingPlanService.getPackingProgress(params!.id);

  return NextResponse.json({ data: progress });
});

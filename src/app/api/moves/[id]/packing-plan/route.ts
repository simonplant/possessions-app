import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';
import { PackPriority } from '@/services/packing-plan';

const factory = ServiceFactory.getInstance();
const packingPlanService = factory.getPackingPlanService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// GET /api/moves/[id]/packing-plan - Generate packing plan for a moving project
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const plan = await packingPlanService.generatePackingPlan(params!.id);

  return NextResponse.json({ data: plan });
});

// POST /api/moves/[id]/packing-plan - Update area priorities
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const body = await request.json();

  // Validate priorities
  if (body.priorities && typeof body.priorities === 'object') {
    const priorities = body.priorities as Record<string, number>;
    for (const [areaId, priority] of Object.entries(priorities)) {
      if (typeof priority !== 'number' || priority < 1 || priority > 5) {
        return NextResponse.json(
          { error: `Invalid priority for area ${areaId}. Must be 1-5.` },
          { status: 400 }
        );
      }
    }

    await packingPlanService.setAreaPriorities(
      params!.id,
      priorities as Record<string, PackPriority>
    );
  }

  const plan = await packingPlanService.generatePackingPlan(params!.id);

  return NextResponse.json({ data: plan });
});

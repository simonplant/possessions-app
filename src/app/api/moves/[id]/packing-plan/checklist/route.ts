import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const packingPlanService = factory.getPackingPlanService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// GET /api/moves/[id]/packing-plan/checklist - Get packing checklist
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const checklist = await packingPlanService.generateChecklist(params!.id);

  return NextResponse.json({ data: checklist });
});

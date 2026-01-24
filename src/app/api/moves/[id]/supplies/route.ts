import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// GET /api/moves/[id]/supplies - Generate supply list for a moving project
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  // Generate supply list based on items at the from location
  const supplyList = await movingService.generateSupplyList(
    userId,
    ownership.resource.fromLocationId ?? undefined
  );

  return NextResponse.json({
    data: {
      projectId: params!.id,
      projectName: ownership.resource.name,
      fromLocation: ownership.resource.fromLocation,
      ...supplyList,
    },
  });
});

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// GET /api/moves/[id] - Get a specific moving project
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const progress = await movingService.getProjectProgress(params!.id);
  return NextResponse.json({ data: { ...ownership.resource, progress } });
});

// PUT /api/moves/[id] - Update a moving project
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const updated = await movingService.updateProject(params!.id, {
    name: body.name as string | undefined,
    description: body.description as string | undefined,
    fromPropertyId: body.fromPropertyId as string | undefined,
    toPropertyId: body.toPropertyId as string | undefined,
    startDate: body.startDate as string | undefined,
    moveDate: body.moveDate as string | undefined,
    completionDate: body.completionDate as string | undefined,
    status: body.status as string | undefined,
    notes: body.notes as string | undefined,
  });

  return NextResponse.json({ data: updated });
});

// DELETE /api/moves/[id] - Delete a moving project
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  await movingService.deleteProject(params!.id);
  return NextResponse.json({ message: 'Project deleted successfully' });
});

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// GET /api/moves/[id]/tasks - Get all tasks for a moving project
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const tasks = await movingService.getProjectTasks(params!.id);
  return NextResponse.json({ data: tasks });
});

// POST /api/moves/[id]/tasks - Create a new task
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const task = await movingService.createTask({
    projectId: params!.id,
    title: body.title as string,
    description: body.description as string | undefined,
    category: body.category as string | undefined,
    dueDate: body.dueDate as string | undefined,
    priority: (body.priority as string) || 'medium',
  });

  return NextResponse.json({ data: task }, { status: 201 });
});

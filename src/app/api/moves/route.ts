import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();

// GET /api/moves - Get all moving projects for the current user
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const includeArchived = searchParams.get('archived') === 'true';

  const projects = await movingService.getUserProjects(userId, includeArchived);
  return NextResponse.json({ data: projects });
});

// POST /api/moves - Create a new moving project
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  const project = body.withDefaultTasks
    ? await movingService.createProjectWithDefaultTasks({
        userId,
        name: body.name as string,
        description: body.description as string | undefined,
        fromPropertyId: body.fromPropertyId as string | undefined,
        toPropertyId: body.toPropertyId as string | undefined,
        moveDate: body.moveDate as string | undefined,
      })
    : await movingService.createProject({
        userId,
        name: body.name as string,
        description: body.description as string | undefined,
        fromPropertyId: body.fromPropertyId as string | undefined,
        toPropertyId: body.toPropertyId as string | undefined,
        startDate: body.startDate as string | undefined,
        moveDate: body.moveDate as string | undefined,
        status: (body.status as string) || 'planning',
      });

  return NextResponse.json({ data: project }, { status: 201 });
});

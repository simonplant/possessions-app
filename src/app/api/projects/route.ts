import { NextResponse, NextRequest } from 'next/server';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';
import { ProjectType } from '@/db/schema/projects';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/projects
 * Get user's projects with optional filtering
 */
export const GET = withAuth(async (request: NextRequest, { userId }) => {
  const projectsService = factory.getProjectsService();

  const { searchParams } = new URL(request.url);
  const includeArchived = searchParams.get('includeArchived') === 'true';
  const type = searchParams.get('type') as ProjectType | null;
  const status = searchParams.get('status') as
    | 'active'
    | 'paused'
    | 'completed'
    | 'cancelled'
    | null;

  const result = await projectsService.getUserProjects(userId, {
    includeArchived,
    type: type || undefined,
    status: status || undefined,
  });

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ projects: result.data });
});

/**
 * POST /api/projects
 * Create a new project
 */
export const POST = withAuth(async (request: NextRequest, { userId }) => {
  const projectsService = factory.getProjectsService();

  const parsed = await parseJsonBody<{
    name?: string;
    type?: string;
    description?: string;
    metadata?: Record<string, unknown>;
  }>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  if (!body.name) {
    return NextResponse.json(
      {
        error: 'Missing required field: name',
        validationErrors: [{ field: 'name', message: 'Name is required' }],
      },
      { status: 400 }
    );
  }

  if (!body.type) {
    return NextResponse.json(
      {
        error: 'Missing required field: type',
        validationErrors: [{ field: 'type', message: 'Type is required' }],
      },
      { status: 400 }
    );
  }

  const validTypes = Object.values(ProjectType);
  if (!validTypes.includes(body.type as ProjectType)) {
    return NextResponse.json(
      {
        error: `Invalid type. Must be one of: ${validTypes.join(', ')}`,
        validationErrors: [
          { field: 'type', message: `Type must be one of: ${validTypes.join(', ')}` },
        ],
      },
      { status: 400 }
    );
  }

  const result = await projectsService.createProject({
    userId,
    name: body.name,
    type: body.type as ProjectType,
    description: body.description,
    metadata: body.metadata,
  });

  if (!result.success) {
    if (result.validationErrors) {
      return NextResponse.json(
        { error: result.error, validationErrors: result.validationErrors },
        { status: 400 }
      );
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ project: result.data }, { status: 201 });
});

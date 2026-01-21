import { NextResponse, NextRequest } from 'next/server';
import { withAuth, ApiError, parseJsonBody } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

/**
 * GET /api/projects/[id]
 * Get a single project with its items
 */
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const projectsService = factory.getProjectsService();

  const result = await projectsService.getProject(params!.id);

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  if (!result.data) {
    return ApiError.notFound('Project');
  }

  // Verify ownership
  if (result.data.userId !== userId) {
    return ApiError.notFound('Project');
  }

  return NextResponse.json({ data: result.data });
});

/**
 * PATCH /api/projects/[id]
 * Update a project
 */
export const PATCH = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const projectsService = factory.getProjectsService();

  // First check ownership
  const existing = await projectsService.getProject(params!.id);
  if (!existing.success) {
    return ApiError.internal(existing.error);
  }
  if (!existing.data) {
    return ApiError.notFound('Project');
  }
  if (existing.data.userId !== userId) {
    return ApiError.notFound('Project');
  }

  const parsed = await parseJsonBody<{
    name?: string;
    description?: string;
    status?: string;
    metadata?: Record<string, unknown>;
  }>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  const result = await projectsService.updateProject(params!.id, {
    name: body.name,
    description: body.description,
    status: body.status as 'active' | 'paused' | 'completed' | 'cancelled' | undefined,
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

  return NextResponse.json({ data: result.data });
});

/**
 * DELETE /api/projects/[id]
 * Delete a project
 */
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const projectsService = factory.getProjectsService();

  // First check ownership
  const existing = await projectsService.getProject(params!.id);
  if (!existing.success) {
    return ApiError.internal(existing.error);
  }
  if (!existing.data) {
    return ApiError.notFound('Project');
  }
  if (existing.data.userId !== userId) {
    return ApiError.notFound('Project');
  }

  const result = await projectsService.deleteProject(params!.id);

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ success: true });
});

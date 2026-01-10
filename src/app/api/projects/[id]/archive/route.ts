import { NextResponse } from 'next/server';
import { withAuth, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

/**
 * POST /api/projects/[id]/archive
 * Archive a project
 */
export const POST = withAuth<RouteParams>(async (_request, { userId }, params) => {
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

  const result = await projectsService.archiveProject(params!.id);

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ project: result.data });
});

/**
 * DELETE /api/projects/[id]/archive
 * Unarchive a project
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

  const result = await projectsService.unarchiveProject(params!.id);

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ project: result.data });
});

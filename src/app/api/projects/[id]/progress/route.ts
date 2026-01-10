import { NextResponse } from 'next/server';
import { withAuth, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

/**
 * GET /api/projects/[id]/progress
 * Get project progress (items processed vs total)
 */
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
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

  const result = await projectsService.getProjectProgress(params!.id);

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ progress: result.data });
});

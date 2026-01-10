import { NextResponse, NextRequest } from 'next/server';
import { withAuth, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string; itemId: string };

/**
 * POST /api/projects/[id]/items/[itemId]/process
 * Mark an item as processed in a project
 */
export const POST = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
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

  const body = (await request.json().catch(() => ({}))) as { notes?: string };

  const result = await projectsService.markItemProcessed(
    params!.id,
    params!.itemId,
    userId,
    body.notes
  );

  if (!result.success) {
    if (result.error === 'Item not in project' || result.error === 'Item is already processed') {
      return ApiError.badRequest(result.error);
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ projectItem: result.data });
});

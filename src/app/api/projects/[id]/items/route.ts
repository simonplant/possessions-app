import { NextResponse, NextRequest } from 'next/server';
import { withAuth, ApiError, parseJsonBody } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();

// Maximum items allowed per bulk operation (prevents memory exhaustion DoS)
const BULK_OPERATION_LIMIT = 1000;

type RouteParams = { id: string };

/**
 * POST /api/projects/[id]/items
 * Add item(s) to a project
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

  const parsed = await parseJsonBody<{
    itemId?: string;
    itemIds?: string[];
    notes?: string;
  }>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Support both single item and bulk add
  if (Array.isArray(body.itemIds)) {
    if (body.itemIds.length > BULK_OPERATION_LIMIT) {
      return ApiError.badRequest(
        `Bulk operations are limited to ${BULK_OPERATION_LIMIT} items per request`
      );
    }
    // Bulk add
    const result = await projectsService.addItemsToProject(params!.id, body.itemIds, userId);
    if (!result.success) {
      return ApiError.internal(result.error);
    }
    return NextResponse.json({
      added: result.data.added,
      skipped: result.data.skipped,
    });
  } else if (body.itemId) {
    // Single item add
    const result = await projectsService.addItemToProject(
      params!.id,
      body.itemId,
      userId,
      body.notes
    );
    if (!result.success) {
      if (result.error === 'Item not found' || result.error === 'Item is already in this project') {
        return ApiError.badRequest(result.error);
      }
      return ApiError.internal(result.error);
    }
    return NextResponse.json({ data: result.data }, { status: 201 });
  } else {
    return NextResponse.json(
      {
        error: 'Missing required field: itemId or itemIds',
        validationErrors: [
          {
            field: 'itemId',
            message: 'Provide itemId for single item or itemIds array for bulk add',
          },
        ],
      },
      { status: 400 }
    );
  }
});

/**
 * DELETE /api/projects/[id]/items
 * Remove an item from a project
 */
export const DELETE = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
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

  const { searchParams } = new URL(request.url);
  const itemId = searchParams.get('itemId');

  if (!itemId) {
    return ApiError.badRequest('Missing required query parameter: itemId');
  }

  const result = await projectsService.removeItemFromProject(params!.id, itemId, userId);

  if (!result.success) {
    if (result.error === 'Item not in project') {
      return ApiError.badRequest(result.error);
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ success: true });
});

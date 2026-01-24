/**
 * GET /api/tile/trackers/[id]
 * Get a specific Tile tracker
 *
 * PUT /api/tile/trackers/[id]
 * Update a Tile tracker
 *
 * DELETE /api/tile/trackers/[id]
 * Delete a Tile tracker
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

/**
 * GET /api/tile/trackers/[id]
 * Get a specific Tile tracker by ID
 */
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const tileService = factory.getTileService();

  const tracker = await tileService.getTracker(userId, params!.id);

  if (!tracker) {
    return ApiError.notFound('Tile tracker');
  }

  return NextResponse.json({ data: tracker });
});

/**
 * PUT /api/tile/trackers/[id]
 * Update a Tile tracker
 *
 * Body:
 * - name?: string
 * - itemId?: string | null
 * - containerId?: string | null
 * - notes?: string | null
 */
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  const tileService = factory.getTileService();
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate that not linking to both item and container
  if (body.itemId && body.containerId) {
    return ApiError.badRequest('Tracker can only be linked to an item OR a container, not both');
  }

  try {
    const tracker = await tileService.updateTracker(userId, params!.id, {
      name: body.name as string | undefined,
      itemId: body.itemId as string | null | undefined,
      containerId: body.containerId as string | null | undefined,
      notes: body.notes as string | null | undefined,
    });

    if (!tracker) {
      return ApiError.notFound('Tile tracker');
    }

    return NextResponse.json({ data: tracker });
  } catch (error) {
    if (error instanceof Error && error.message.includes('can only be linked')) {
      return ApiError.badRequest(error.message);
    }
    throw error;
  }
});

/**
 * DELETE /api/tile/trackers/[id]
 * Delete a Tile tracker
 */
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const tileService = factory.getTileService();

  const deleted = await tileService.deleteTracker(userId, params!.id);

  if (!deleted) {
    return ApiError.notFound('Tile tracker');
  }

  return NextResponse.json({ success: true });
});

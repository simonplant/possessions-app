/**
 * POST /api/tile/trackers/[id]/lost
 * Set lost mode on a Tile device
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

/**
 * POST /api/tile/trackers/[id]/lost
 * Enable or disable lost mode on a Tile device
 *
 * When enabled, the Tile Network helps find the device by
 * anonymously using other Tile users' phones to detect it.
 *
 * Body:
 * - isLost: boolean (required)
 */
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const tileService = factory.getTileService();
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  if (typeof body.isLost !== 'boolean') {
    return ApiError.badRequest('isLost must be a boolean');
  }

  // Verify tracker exists
  const tracker = await tileService.getTracker(userId, params!.id);
  if (!tracker) {
    return ApiError.notFound('Tile tracker');
  }

  // Set lost mode
  const success = await tileService.setLostMode(userId, params!.id, body.isLost);

  if (!success) {
    return NextResponse.json(
      { error: 'Failed to update lost mode', success: false },
      { status: 400 }
    );
  }

  return NextResponse.json({
    success: true,
    isLost: body.isLost,
    message: body.isLost
      ? 'Lost mode enabled. Tile Network will help find your device.'
      : 'Lost mode disabled.',
  });
});

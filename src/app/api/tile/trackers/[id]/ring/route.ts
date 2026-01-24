/**
 * POST /api/tile/trackers/[id]/ring
 * Ring a Tile device to help find it
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

/**
 * POST /api/tile/trackers/[id]/ring
 * Trigger audible alert on a Tile device
 *
 * The Tile will ring for approximately 10 seconds
 */
export const POST = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const tileService = factory.getTileService();

  // Verify tracker exists
  const tracker = await tileService.getTracker(userId, params!.id);
  if (!tracker) {
    return ApiError.notFound('Tile tracker');
  }

  // Ring the device
  const result = await tileService.ringDevice(userId, params!.id);

  if (!result.success) {
    return NextResponse.json(
      { error: result.error || 'Failed to ring Tile', success: false },
      { status: 400 }
    );
  }

  return NextResponse.json({
    success: true,
    durationSeconds: result.durationSeconds,
    message: 'Tile is ringing',
  });
});

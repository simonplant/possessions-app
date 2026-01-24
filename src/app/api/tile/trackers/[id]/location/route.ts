/**
 * GET /api/tile/trackers/[id]/location
 * Get last known location for a Tile tracker
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

/**
 * GET /api/tile/trackers/[id]/location
 * Get the last known location of a Tile device
 *
 * Location is sourced from:
 * - Owner's phone (when in Bluetooth range)
 * - Tile Network (crowdsourced location from other Tile users)
 *
 * Returns null if no location data is available
 */
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const tileService = factory.getTileService();

  // Verify tracker exists
  const tracker = await tileService.getTracker(userId, params!.id);
  if (!tracker) {
    return ApiError.notFound('Tile tracker');
  }

  // Get last known location
  const location = await tileService.getLastKnownLocation(userId, params!.id);

  return NextResponse.json({
    data: location,
    hasLocation: location !== null,
  });
});

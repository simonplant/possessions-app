/**
 * POST /api/tile/trackers/sync
 * Sync Tile devices from cloud
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * POST /api/tile/trackers/sync
 * Synchronize Tile device data from Tile cloud
 *
 * Updates last seen timestamps and location data for
 * existing Tile trackers based on Tile cloud data.
 */
export const POST = withAuth(async (_request, { userId }) => {
  const tileService = factory.getTileService();

  const syncedCount = await tileService.syncDevices(userId);

  return NextResponse.json({
    success: true,
    syncedCount,
    message: syncedCount > 0 ? `Synced ${syncedCount} Tile device(s)` : 'No updates available',
  });
});

/**
 * Tracker Pairing Guides API Route
 * HW-INT-002: Bluetooth tracker marketplace - AirTag, Tile affiliate
 *
 * GET /api/trackers/marketplace/guides - Get pairing guides for trackers
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';
import { TrackerType } from '@/db/schema/trackers';

/**
 * GET /api/trackers/marketplace/guides
 * Get pairing guides for trackers
 *
 * Query params:
 * - type: Tracker type (airtag, tile, smarttag, chipolo, generic_ble)
 *         If not provided, returns all guides
 */
export const GET = withAuth(async (req: NextRequest) => {
  try {
    const factory = ServiceFactory.getInstance();
    const service = factory.getTrackerMarketplaceService();

    const { searchParams } = new URL(req.url);
    const trackerType = searchParams.get('type') as TrackerType | null;

    if (trackerType) {
      // Validate tracker type
      const validTypes: TrackerType[] = ['airtag', 'tile', 'smarttag', 'chipolo', 'generic_ble', 'unknown'];
      if (!validTypes.includes(trackerType)) {
        return NextResponse.json(
          { error: `Invalid tracker type. Valid types: ${validTypes.join(', ')}` },
          { status: 400 }
        );
      }

      const guide = await service.getPairingGuide(trackerType);
      return NextResponse.json({ data: guide });
    }

    // Return all guides
    const guides = await service.getAllPairingGuides();
    return NextResponse.json({ data: guides });
  } catch (error) {
    logError(error, {
      route: '/api/trackers/marketplace/guides',
      userAction: 'getPairingGuides',
    });
    return NextResponse.json({ error: 'Failed to fetch pairing guides' }, { status: 500 });
  }
});

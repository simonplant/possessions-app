import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/trackers/battery/low
 * Get trackers with low battery that need attention
 *
 * Returns trackers where battery is below 20% and alert
 * hasn't been dismissed in the last 7 days.
 *
 * PROMPT-004: Tracker battery alerts
 */
export const GET = withAuth(async (_request, { userId }) => {
  const trackerBatteryService = factory.getTrackerBatteryService();

  const lowBatteryTrackers = await trackerBatteryService.getLowBatteryTrackers(userId);

  return NextResponse.json({
    data: lowBatteryTrackers,
    count: lowBatteryTrackers.length,
  });
});

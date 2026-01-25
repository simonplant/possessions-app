import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { BatteryStatus } from '@/db/schema/trackers';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/trackers/battery
 * Get all trackers with their battery status
 *
 * PROMPT-004: Tracker battery alerts
 */
export const GET = withAuth(async (_request, { userId }) => {
  const trackerBatteryService = factory.getTrackerBatteryService();

  const trackers = await trackerBatteryService.getTrackersWithBattery(userId);

  return NextResponse.json({ data: trackers });
});

/**
 * POST /api/trackers/battery
 * Batch update battery status from SDK scan
 *
 * Body:
 * - updates: Array<{ bleDeviceId: string, batteryLevel: number | null, batteryStatus?: BatteryStatus }>
 *
 * PROMPT-004: Tracker battery alerts
 */
export const POST = withAuth(async (request, { userId }) => {
  const trackerBatteryService = factory.getTrackerBatteryService();
  const parsed = await parseJsonBody<{ updates: Array<{ bleDeviceId: string; batteryLevel: number | null; batteryStatus?: string }> }>(request);

  if (!parsed.success) return parsed.response;

  const { updates } = parsed.data;

  if (!Array.isArray(updates)) {
    return ApiError.badRequest('updates must be an array');
  }

  // Validate battery status values
  const validStatuses = Object.values(BatteryStatus);
  for (const update of updates) {
    if (!update.bleDeviceId) {
      return ApiError.badRequest('Each update must have a bleDeviceId');
    }
    if (update.batteryStatus && !validStatuses.includes(update.batteryStatus as BatteryStatus)) {
      return ApiError.badRequest(`Invalid battery status. Must be one of: ${validStatuses.join(', ')}`);
    }
  }

  const updatedCount = await trackerBatteryService.batchUpdateBatteryStatus(
    userId,
    updates.map((u) => ({
      bleDeviceId: u.bleDeviceId,
      batteryLevel: u.batteryLevel,
      batteryStatus: u.batteryStatus as BatteryStatus | undefined,
    }))
  );

  return NextResponse.json({
    success: true,
    updatedCount,
  });
});

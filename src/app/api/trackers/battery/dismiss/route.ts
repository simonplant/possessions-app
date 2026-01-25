import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * POST /api/trackers/battery/dismiss
 * Dismiss a low battery alert for a tracker
 *
 * Alert will reappear after 7 days if battery is still low.
 *
 * Body:
 * - trackerId: string
 *
 * PROMPT-004: Tracker battery alerts
 */
export const POST = withAuth(async (request, { userId }) => {
  const trackerBatteryService = factory.getTrackerBatteryService();
  const parsed = await parseJsonBody<{ trackerId: string }>(request);

  if (!parsed.success) return parsed.response;

  const { trackerId } = parsed.data;

  if (!trackerId) {
    return ApiError.badRequest('trackerId is required');
  }

  const success = await trackerBatteryService.dismissBatteryAlert(userId, trackerId);

  if (!success) {
    return ApiError.notFound('Tracker');
  }

  return NextResponse.json({ success: true });
});

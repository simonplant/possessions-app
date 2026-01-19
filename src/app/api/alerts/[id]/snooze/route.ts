import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { AlertService } from '@/services/alert';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const alertService = new AlertService(db);

type RouteParams = { id: string };

/**
 * POST /api/alerts/[id]/snooze - Snooze an alert
 *
 * Request body (optional):
 * - hours: number - Hours to snooze for (default: 24)
 */
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<{ hours?: number }>(request);
  const hours = parsed.success ? parsed.data.hours || 24 : 24;

  const result = await alertService.snoozeAlert(params!.id, userId, hours);

  if (!result) {
    return ApiError.notFound('Alert not found');
  }

  return NextResponse.json({
    success: true,
    message: `Alert snoozed for ${hours} hours`,
  });
});

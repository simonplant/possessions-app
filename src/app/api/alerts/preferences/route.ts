import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { AlertService } from '@/services/alert';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import type { AlertType, AlertFrequency } from '@/db/schema/alerts';

const alertService = new AlertService(db);

/**
 * GET /api/alerts/preferences - Get user's alert preferences
 */
export const GET = withAuth(async (_request, { userId }) => {
  const prefs = await alertService.getPreferences(userId);
  return NextResponse.json({ data: prefs });
});

/**
 * PUT /api/alerts/preferences - Update user's alert preferences
 *
 * Request body:
 * - alertsEnabled?: boolean - Master on/off for alerts
 * - maxAlertsOnDashboard?: number - Max alerts shown on dashboard (1-10)
 * - pushNotificationsEnabled?: boolean - Enable push notifications
 * - typeFrequencies?: Record<AlertType, AlertFrequency> - Per-type frequency settings
 * - typePushSettings?: Record<AlertType, boolean> - Per-type push notification settings
 */
export const PUT = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    alertsEnabled?: boolean;
    maxAlertsOnDashboard?: number;
    pushNotificationsEnabled?: boolean;
    typeFrequencies?: Record<AlertType, AlertFrequency>;
    typePushSettings?: Record<AlertType, boolean>;
  }>(request);

  if (!parsed.success) {
    return ApiError.badRequest('Invalid request body');
  }

  const { data } = parsed;

  // Validate maxAlertsOnDashboard
  if (data.maxAlertsOnDashboard !== undefined) {
    if (data.maxAlertsOnDashboard < 1 || data.maxAlertsOnDashboard > 10) {
      return ApiError.badRequest('maxAlertsOnDashboard must be between 1 and 10');
    }
  }

  const updated = await alertService.updatePreferences(userId, data);

  return NextResponse.json({
    success: true,
    data: updated,
    message: 'Preferences updated',
  });
});

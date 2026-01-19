import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { AlertService } from '@/services/alert';
import { withAuth } from '@/lib/api';

const alertService = new AlertService(db);

/**
 * GET /api/alerts - List active alerts for the authenticated user
 *
 * Query params:
 * - limit: number - Max alerts to return (default: 3, respects user preferences)
 * - all: boolean - If true, include dismissed/snoozed alerts (default: false)
 */
export const GET = withAuth(async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;
  const limit = parseInt(searchParams.get('limit') || '3', 10);
  const includeAll = searchParams.get('all') === 'true';

  // Generate any new alerts based on current inventory state
  await alertService.generateAllAlerts(userId);

  let alerts;
  if (includeAll) {
    alerts = await alertService.getAllAlerts(userId, { limit });
  } else {
    alerts = await alertService.getActiveAlerts(userId, { limit });
  }

  return NextResponse.json({ data: alerts, count: alerts.length });
});

/**
 * POST /api/alerts/generate - Force regenerate all alerts
 * Useful for testing or after bulk updates
 */
export const POST = withAuth(async (request, { userId }) => {
  await alertService.generateAllAlerts(userId);

  const alerts = await alertService.getActiveAlerts(userId);

  return NextResponse.json({
    success: true,
    data: alerts,
    count: alerts.length,
    message: 'Alerts regenerated successfully',
  });
});

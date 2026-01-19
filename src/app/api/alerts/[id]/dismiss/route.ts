import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { AlertService } from '@/services/alert';
import { withAuth, ApiError } from '@/lib/api';

const alertService = new AlertService(db);

type RouteParams = { id: string };

/**
 * POST /api/alerts/[id]/dismiss - Dismiss an alert
 */
export const POST = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const result = await alertService.dismissAlert(params!.id, userId);

  if (!result) {
    return ApiError.notFound('Alert not found');
  }

  return NextResponse.json({
    success: true,
    message: 'Alert dismissed',
  });
});

import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { PendingActionService } from '@/services/pending-action';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const pendingActionService = new PendingActionService(db);

type RouteParams = { id: string };

/**
 * POST /api/pending-actions/[id]/confirm - Confirm and execute a pending action
 *
 * Request body (optional):
 * - feedback: string - User feedback about the action
 */
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<{ feedback?: string }>(request);
  const feedback = parsed.success ? parsed.data.feedback : undefined;

  const result = await pendingActionService.confirm(
    params!.id,
    userId,
    feedback
  );

  if (!result.success) {
    return ApiError.badRequest(result.error || 'Failed to confirm action');
  }

  return NextResponse.json({
    success: true,
    message: 'Action confirmed and executed',
    resultResourceId: result.resultResourceId,
  });
});

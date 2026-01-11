import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { PendingActionService } from '@/services/pending-action';
import { withAuth } from '@/lib/api';

const pendingActionService = new PendingActionService(db);

/**
 * GET /api/pending-actions/count - Get count of pending actions for the authenticated user
 *
 * Used for notification badges in the UI
 */
export const GET = withAuth(async (_request, { userId }) => {
  // First, expire any past-due actions
  await pendingActionService.expirePendingActions();

  const count = await pendingActionService.getPendingCount(userId);

  return NextResponse.json({ count });
});

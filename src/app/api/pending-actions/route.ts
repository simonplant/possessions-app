import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { PendingActionService } from '@/services/pending-action';
import { withAuth } from '@/lib/api';

const pendingActionService = new PendingActionService(db);

/**
 * GET /api/pending-actions - List pending actions for the authenticated user
 *
 * Query params:
 * - all: boolean - If true, include confirmed/rejected/expired actions (default: false)
 * - limit: number - Max number of actions to return (default: 50)
 */
export const GET = withAuth(async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;
  const includeAll = searchParams.get('all') === 'true';
  const limit = parseInt(searchParams.get('limit') || '50', 10);

  // First, expire any past-due actions
  await pendingActionService.expirePendingActions();

  let actions;
  if (includeAll) {
    actions = await pendingActionService.getAll(userId, limit);
  } else {
    actions = await pendingActionService.getPending(userId);
  }

  return NextResponse.json({ data: actions, count: actions.length });
});

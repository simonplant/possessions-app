import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { PendingActionService } from '@/services/pending-action';
import { withAuth, verifyOwnership } from '@/lib/api';

const pendingActionService = new PendingActionService(db);

type RouteParams = { id: string };

/**
 * GET /api/pending-actions/[id] - Get a specific pending action
 */
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const action = await pendingActionService.get(params!.id);

  const ownership = verifyOwnership(action, action?.userId, userId, 'Action');
  if (!ownership.success) return ownership.response;

  return NextResponse.json({ data: ownership.resource });
});

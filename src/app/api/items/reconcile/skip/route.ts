import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();

/**
 * POST /api/items/reconcile/skip
 * Skip an item during reconciliation (mark as UNKNOWN)
 * Body:
 * - itemId: string - item ID to skip
 * - notes?: string - optional notes
 */
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    itemId: string;
    notes?: string;
  }>(request);

  if (!parsed.success) return parsed.response;

  const { itemId, notes } = parsed.data;

  if (!itemId || typeof itemId !== 'string') {
    return ApiError.badRequest('itemId is required');
  }

  const reconciliationService = factory.getReconciliationService();

  const result = await reconciliationService.skipItem({
    itemId,
    userId,
    actorId: userId,
    notes,
  });

  if (!result.success) {
    return ApiError.badRequest(result.error ?? 'Failed to skip item');
  }

  return NextResponse.json({
    data: result,
    message: 'Item skipped',
  });
});

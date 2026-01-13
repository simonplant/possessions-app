import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { ConditionService } from '@/services/condition';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';
import { ItemCondition } from '@/db/schema/items';

const inventoryService = new InventoryService(db);
const conditionService = new ConditionService(db);

type RouteParams = { id: string };

const VALID_CONDITIONS: ItemCondition[] = ['new', 'excellent', 'good', 'fair', 'poor'];

// GET /api/items/[id]/condition - Get current condition and photos
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const conditionData = await conditionService.getItemCondition(params!.id);
  const resaleEstimate = await conditionService.getEstimatedResaleValue(params!.id);

  return NextResponse.json({
    data: {
      ...conditionData,
      resaleEstimate,
    },
  });
});

// POST /api/items/[id]/condition - Update condition (with optional photo)
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const { condition, photoUrl, notes } = body;

  // Validate condition field
  if (!condition) {
    return ApiError.badRequest('condition is required');
  }

  if (!VALID_CONDITIONS.includes(condition as ItemCondition)) {
    return ApiError.badRequest(
      `Invalid condition. Must be one of: ${VALID_CONDITIONS.join(', ')}`
    );
  }

  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const result = await conditionService.updateCondition({
    itemId: params!.id,
    condition: condition as ItemCondition,
    photoUrl: photoUrl as string | undefined,
    notes: notes as string | undefined,
    actorId: userId,
  });

  return NextResponse.json({
    data: result.item,
    historyEvent: result.historyEvent,
    message: `Condition updated to: ${condition}`,
  });
});

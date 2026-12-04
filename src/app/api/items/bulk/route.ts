import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { deleteItem, getItem, moveItems, setItemState, updateItem } from '@/domain';
import { webActor, type ItemState } from '@/domain/types';

const BULK_LIMIT = 100;
const VALID_BULK_ACTIONS = ['delete', 'updateState', 'moveToArea', 'assignCategory'] as const;
type BulkAction = (typeof VALID_BULK_ACTIONS)[number];

/**
 * POST /api/items/bulk - `{ action, itemIds, data }`.
 * moveToArea is one change (moveItems, `data.placeId` or `data.areaId`/`data.containerId`);
 * the others are one change per item, written only after every ID is checked.
 */
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;
  const { action, itemIds } = parsed.data;
  const data = (parsed.data.data ?? {}) as Record<string, unknown>;

  if (!Array.isArray(itemIds) || itemIds.length === 0 || itemIds.length > BULK_LIMIT) {
    return ApiError.badRequest(`itemIds must hold 1 to ${BULK_LIMIT} IDs`);
  }
  if (!VALID_BULK_ACTIONS.includes(action as BulkAction)) {
    return ApiError.badRequest(
      'Invalid action. Use: delete, updateState, moveToArea, or assignCategory'
    );
  }
  const ids = [...new Set((itemIds as string[]).map((id) => String(id).toLowerCase()))];
  const actor = webActor(userId);

  if (action === 'moveToArea') {
    const target = data.placeId ?? data.containerId ?? data.areaId;
    if (target === undefined) return ApiError.badRequest('data.placeId is required');
    const { changeId } = await moveItems(actor, ids, target as string);
    return NextResponse.json({ data: { updated: ids.length, changeIds: [changeId] } });
  }

  for (const id of ids) await getItem(userId, id);

  const changeIds: string[] = [];
  for (const id of ids) {
    const r =
      action === 'delete'
        ? await deleteItem(actor, id)
        : action === 'updateState'
          ? await setItemState(actor, id, { state: data.state as ItemState })
          : await updateItem(actor, id, { category: data.category });
    changeIds.push(r.changeId);
  }
  const count = action === 'delete' ? { deleted: ids.length } : { updated: ids.length };
  return NextResponse.json({ data: { ...count, changeIds } });
});

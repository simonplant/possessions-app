import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody } from '@/lib/api';
import { pick } from '@/lib/api/fields';
import { deleteItem, getItem, updateItem } from '@/domain';
import { webActor } from '@/domain/types';

type RouteParams = { id: string };

/** Only these fields are editable here; place and state have their own routes. */
const EDITABLE = ['name', 'description', 'category', 'quantity', 'value', 'purchaseDate', 'notes'];

// GET /api/items/[id] - the item with its path and files
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  return NextResponse.json({ data: await getItem(userId, params?.id as string) });
});

// PATCH /api/items/[id] - edit the item's fields
export const PATCH = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;
  const { changeId, item } = await updateItem(
    webActor(userId),
    params?.id as string,
    pick(parsed.data, EDITABLE)
  );
  return NextResponse.json({ data: item, meta: { changeId } });
});

// DELETE /api/items/[id] - soft delete; undo restores it
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const { changeId } = await deleteItem(webActor(userId), params?.id as string);
  return NextResponse.json({ success: true, meta: { changeId } });
});

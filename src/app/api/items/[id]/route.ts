import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody } from '@/lib/api';
import { deleteItem, getItem, updateItem } from '@/domain';
import { webActor, type ItemFields } from '@/domain/types';
import * as v from '@/domain/validate';

type RouteParams = { id: string };

/** R13 light edits: exactly these fields; agents change the rest over MCP. */
const EDITABLE = ['name', 'category', 'description', 'value'] as const;

// GET /api/items/[id] - the item with its path and files
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  return NextResponse.json({ data: await getItem(userId, params?.id as string) });
});

// PATCH /api/items/[id] - edit the item's fields
export const PATCH = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;
  const fields = v.record(parsed.data, 'body');
  v.onlyKeys(fields, EDITABLE, '');
  const { changeId, item } = await updateItem(
    webActor(userId),
    params?.id as string,
    fields as ItemFields
  );
  return NextResponse.json({ data: item, meta: { changeId } });
});

// DELETE /api/items/[id] - soft delete; undo restores it
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const { changeId } = await deleteItem(webActor(userId), params?.id as string);
  return NextResponse.json({ success: true, meta: { changeId } });
});

import { NextResponse } from 'next/server';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { withAuth, parseJsonBody } from '@/lib/api';
import { pick } from '@/lib/api/fields';
import { addItems } from '@/domain';
import { webActor, type NewItem } from '@/domain/types';

const NEW_ITEM_KEYS = [
  'name',
  'description',
  'category',
  'quantity',
  'value',
  'purchaseDate',
  'notes',
  'placeId',
  'state',
] as const;

// GET /api/items - the user's live items, newest first
export const GET = withAuth(async (_request, { userId }) => {
  const rows = await db
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), isNull(items.deletedAt)))
    .orderBy(desc(items.createdAt));
  return NextResponse.json({ data: rows });
});

// POST /api/items - create one item
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;
  const entry = pick(parsed.data, NEW_ITEM_KEYS) as NewItem;
  const { changeId, items: created } = await addItems(webActor(userId), [entry]);
  return NextResponse.json({ data: created[0], meta: { changeId } }, { status: 201 });
});

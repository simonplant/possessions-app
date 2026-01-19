import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { items, ItemState } from '@/db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

interface BulkDeleteBody {
  itemIds: string[];
}

// DELETE /api/items/drafts/bulk-delete - Bulk delete draft items
export const DELETE = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<BulkDeleteBody>(request);
  if (!parsed.success) return parsed.response;

  const { itemIds } = parsed.data;

  if (!Array.isArray(itemIds) || itemIds.length === 0) {
    return ApiError.badRequest('itemIds array is required');
  }

  // Get the items to verify ownership and draft state
  const itemsToDelete = await db.query.items.findMany({
    where: and(eq(items.userId, userId), inArray(items.id, itemIds)),
  });

  // Filter to only draft items
  const draftItems = itemsToDelete.filter((item) => item.state === ItemState.DRAFT);

  if (draftItems.length === 0) {
    return ApiError.badRequest('No draft items found to delete');
  }

  // Delete the draft items
  const draftIds = draftItems.map((item) => item.id);
  await db.delete(items).where(and(eq(items.userId, userId), inArray(items.id, draftIds)));

  return NextResponse.json({
    success: true,
    deletedCount: draftIds.length,
    message: `Deleted ${draftIds.length} draft${draftIds.length === 1 ? '' : 's'}`,
  });
});

import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { RecentItemsService } from '@/services/recent-items';
import { withAuth, verifyOwnership, parseJsonBody, validateUUIDParam } from '@/lib/api';

const inventoryService = new InventoryService(db);
const recentItemsService = new RecentItemsService(db);

type RouteParams = { id: string };

// Get single item
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const item = await inventoryService.getItem(idResult.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  // Record access for recent items tracking (DATA-009)
  // Run async without blocking the response
  recentItemsService.recordAccess(idResult.id, 'view').catch(() => {
    // Silently ignore access tracking errors
  });

  return NextResponse.json({ data: ownership.resource });
});

// Update item
export const PATCH = withAuth<RouteParams>(async (request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const item = await inventoryService.getItem(idResult.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const updatedItem = await inventoryService.updateItem(
    idResult.id,
    parsed.data as Parameters<typeof inventoryService.updateItem>[1]
  );

  // Record edit access for recent items tracking (DATA-009)
  recentItemsService.recordAccess(idResult.id, 'edit').catch(() => {
    // Silently ignore access tracking errors
  });

  return NextResponse.json({ data: updatedItem });
});

// Delete item
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  const item = await inventoryService.getItem(idResult.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  await inventoryService.deleteItem(idResult.id);
  return NextResponse.json({ success: true });
});

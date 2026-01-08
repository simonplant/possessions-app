import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const inventoryService = new InventoryService(db);

// Get all items for authenticated user
export const GET = withAuth(async (_request, { userId }) => {
  const items = await inventoryService.getUserItems(userId);
  return NextResponse.json({ items });
});

// Create new item for authenticated user
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  if (!body.name || typeof body.name !== 'string') {
    return ApiError.badRequest('name is required');
  }

  const item = await inventoryService.createItem({
    ...body,
    name: body.name,
    userId,
  } as Parameters<typeof inventoryService.createItem>[0]);

  return NextResponse.json({ item }, { status: 201 });
});

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';

/**
 * POST /api/items/[id]/sold
 * Mark a listed item as sold
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();

    const { soldPrice, notes } = body;

    if (soldPrice === undefined || typeof soldPrice !== 'number' || soldPrice < 0) {
      return NextResponse.json(
        { error: 'soldPrice must be a non-negative number' },
        { status: 400 }
      );
    }

    const inventoryService = new InventoryService(db);
    const item = await inventoryService.getItem(id);

    if (!item || item.userId !== session.user.id) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const updatedItem = await inventoryService.markItemSold({
      itemId: id,
      soldPrice,
      actorId: session.user.id,
      notes,
    });

    return NextResponse.json({
      item: updatedItem,
      message: `Item sold for $${soldPrice}`,
    });
  } catch (error) {
    console.error('Error marking item sold:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

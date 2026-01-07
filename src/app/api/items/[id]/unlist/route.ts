import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';

/**
 * POST /api/items/[id]/unlist
 * Remove an item from sale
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
    const body = await request.json().catch(() => ({}));

    const { notes } = body;

    const inventoryService = new InventoryService(db);
    const item = await inventoryService.getItem(id);

    if (!item || item.userId !== session.user.id) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const updatedItem = await inventoryService.unlistItem({
      itemId: id,
      actorId: session.user.id,
      notes,
    });

    return NextResponse.json({
      item: updatedItem,
      message: 'Item removed from sale',
    });
  } catch (error) {
    console.error('Error unlisting item:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

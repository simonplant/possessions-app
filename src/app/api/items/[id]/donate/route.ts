import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';

/**
 * POST /api/items/[id]/donate
 * Donate an item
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

    const { recipient, notes } = body;

    const inventoryService = new InventoryService(db);
    const item = await inventoryService.getItem(id);

    if (!item || item.userId !== session.user.id) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const updatedItem = await inventoryService.donateItem({
      itemId: id,
      recipient,
      actorId: session.user.id,
      notes,
    });

    return NextResponse.json({
      item: updatedItem,
      message: recipient ? `Item donated to ${recipient}` : 'Item donated',
    });
  } catch (error) {
    console.error('Error donating item:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

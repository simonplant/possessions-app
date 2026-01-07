import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';

/**
 * POST /api/items/[id]/loan
 * Loan an item to someone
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

    const { loanedTo, expectedReturnDate, notes } = body;

    if (!loanedTo || typeof loanedTo !== 'string') {
      return NextResponse.json(
        { error: 'loanedTo is required' },
        { status: 400 }
      );
    }

    const inventoryService = new InventoryService(db);
    const item = await inventoryService.getItem(id);

    if (!item || item.userId !== session.user.id) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const updatedItem = await inventoryService.loanItem({
      itemId: id,
      loanedTo,
      expectedReturnDate,
      actorId: session.user.id,
      notes,
    });

    return NextResponse.json({
      item: updatedItem,
      message: `Item loaned to ${loanedTo}`,
    });
  } catch (error) {
    console.error('Error loaning item:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

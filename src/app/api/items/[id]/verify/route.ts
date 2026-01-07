import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { DataCurrencyService } from '@/services/data-currency';

/**
 * POST /api/items/[id]/verify
 * Record a verification event for an item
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

    const { status, newLocationId, newPropertyId, evidencePhotoUrl, notes } = body;

    if (!status || !['confirmed', 'moved', 'not_found', 'details_wrong'].includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status. Must be: confirmed, moved, not_found, or details_wrong' },
        { status: 400 }
      );
    }

    const inventoryService = new InventoryService(db);
    const item = await inventoryService.getItem(id);

    if (!item || item.userId !== session.user.id) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const dataCurrencyService = new DataCurrencyService(db);
    const updatedItem = await dataCurrencyService.recordVerification({
      itemId: id,
      actorId: session.user.id,
      status,
      newLocationId,
      newPropertyId,
      evidencePhotoUrl,
      notes,
    });

    return NextResponse.json({
      item: updatedItem,
      message: `Item verification recorded: ${status}`,
    });
  } catch (error) {
    console.error('Error verifying item:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

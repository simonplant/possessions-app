import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/items/[id]/history
 * Get the complete history timeline for an item
 *
 * PRD Requirement: "Where was this last known to be?" - provides the answer with evidence
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    // Verify item ownership
    const item = await inventoryService.getItem(id);
    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }
    if (item.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Get history timeline
    const history = await inventoryService.getItemHistory(id);

    return NextResponse.json({ data: history });
  } catch (error) {
    console.error('Error fetching item history:', error);
    return NextResponse.json({ error: 'Failed to fetch item history' }, { status: 500 });
  }
}

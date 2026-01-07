import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

// Get valuation history for an item
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();
    const valuationService = factory.getValuationService();

    // Verify item belongs to user
    const item = await inventoryService.getItem(id);
    if (!item || item.userId !== session.user.id) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const valuations = await valuationService.getValuationHistory(id);
    const depreciation = await valuationService.getDepreciationRate(id);

    return NextResponse.json({
      valuations,
      depreciation,
      currentValue: item.currentValue,
    });
  } catch (error) {
    console.error('Error fetching valuations:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Record a new valuation for an item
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

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();
    const valuationService = factory.getValuationService();

    // Verify item belongs to user
    const item = await inventoryService.getItem(id);
    if (!item || item.userId !== session.user.id) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    // Validate required fields
    if (!body.value || !body.valuationType) {
      return NextResponse.json(
        { error: 'Missing required fields: value, valuationType' },
        { status: 400 }
      );
    }

    const valuation = await valuationService.recordValuation({
      itemId: id,
      value: parseFloat(body.value),
      valuationType: body.valuationType,
      source: body.source,
      confidence: body.confidence ? parseFloat(body.confidence) : undefined,
      notes: body.notes,
      evidenceUrl: body.evidenceUrl,
      valuedAt: body.valuedAt ? new Date(body.valuedAt) : undefined,
    });

    return NextResponse.json({ valuation }, { status: 201 });
  } catch (error) {
    console.error('Error recording valuation:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

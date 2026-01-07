import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/properties
 * Get all properties for the current user
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    const properties = await inventoryService.getUserProperties(session.user.id);

    return NextResponse.json({ data: properties });
  } catch (error) {
    console.error('Error fetching properties:', error);
    return NextResponse.json(
      { error: 'Failed to fetch properties' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/properties
 * Create a new property
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    const property = await inventoryService.createProperty({
      userId: session.user.id,
      name: body.name,
      type: body.type,
      address: body.address,
      notes: body.notes,
      monthlyCost: body.monthlyCost,
      costStartDate: body.costStartDate,
    });

    return NextResponse.json({ data: property }, { status: 201 });
  } catch (error) {
    console.error('Error creating property:', error);
    return NextResponse.json(
      { error: 'Failed to create property' },
      { status: 500 }
    );
  }
}

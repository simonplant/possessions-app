import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/properties/[id]/locations
 * Get all locations for a specific property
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

    // Verify property ownership
    const property = await inventoryService.getProperty(id);
    if (!property) {
      return NextResponse.json({ error: 'Property not found' }, { status: 404 });
    }
    if (property.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const locations = await inventoryService.getPropertyLocations(id);

    return NextResponse.json({ data: locations });
  } catch (error) {
    console.error('Error fetching locations:', error);
    return NextResponse.json({ error: 'Failed to fetch locations' }, { status: 500 });
  }
}

/**
 * POST /api/properties/[id]/locations
 * Create a new location within a property
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    // Verify property ownership
    const property = await inventoryService.getProperty(id);
    if (!property) {
      return NextResponse.json({ error: 'Property not found' }, { status: 404 });
    }
    if (property.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();

    const location = await inventoryService.createLocation({
      propertyId: id,
      name: body.name,
      type: body.type,
      description: body.description,
      floor: body.floor,
    });

    return NextResponse.json({ data: location }, { status: 201 });
  } catch (error) {
    console.error('Error creating location:', error);
    return NextResponse.json({ error: 'Failed to create location' }, { status: 500 });
  }
}

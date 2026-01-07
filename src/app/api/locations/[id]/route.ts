import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/locations/[id]
 * Get a specific location by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    const location = await inventoryService.getLocation(params.id);

    if (!location) {
      return NextResponse.json({ error: 'Location not found' }, { status: 404 });
    }

    // Verify ownership via property
    if (location.property && location.property.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({ data: location });
  } catch (error) {
    console.error('Error fetching location:', error);
    return NextResponse.json(
      { error: 'Failed to fetch location' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/locations/[id]
 * Update a location
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    // Verify ownership
    const existing = await inventoryService.getLocation(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Location not found' }, { status: 404 });
    }
    if (existing.property && existing.property.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();

    const location = await inventoryService.updateLocation(params.id, {
      name: body.name,
      type: body.type,
      description: body.description,
      floor: body.floor,
    });

    return NextResponse.json({ data: location });
  } catch (error) {
    console.error('Error updating location:', error);
    return NextResponse.json(
      { error: 'Failed to update location' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/locations/[id]
 * Delete a location
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    // Verify ownership
    const existing = await inventoryService.getLocation(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Location not found' }, { status: 404 });
    }
    if (existing.property && existing.property.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await inventoryService.deleteLocation(params.id);

    return NextResponse.json({ message: 'Location deleted successfully' });
  } catch (error) {
    console.error('Error deleting location:', error);
    return NextResponse.json(
      { error: 'Failed to delete location' },
      { status: 500 }
    );
  }
}

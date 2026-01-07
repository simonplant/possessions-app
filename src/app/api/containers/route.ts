import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/containers
 * Get all containers for the current user
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    const containers = await inventoryService.getUserContainers(session.user.id);

    return NextResponse.json({ data: containers });
  } catch (error) {
    console.error('Error fetching containers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch containers' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/containers
 * Create a new container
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

    const container = await inventoryService.createContainer({
      userId: session.user.id,
      name: body.name,
      type: body.type,
      description: body.description,
      currentPropertyId: body.currentPropertyId,
      currentLocationId: body.currentLocationId,
      label: body.label,
      externalId: body.externalId,
      isSealed: body.isSealed || false,
      isPacked: body.isPacked || false,
    });

    return NextResponse.json({ data: container }, { status: 201 });
  } catch (error) {
    console.error('Error creating container:', error);
    return NextResponse.json(
      { error: 'Failed to create container' },
      { status: 500 }
    );
  }
}

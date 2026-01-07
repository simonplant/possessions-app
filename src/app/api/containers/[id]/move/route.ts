import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * POST /api/containers/[id]/move
 * Move a container to a new location
 *
 * Body:
 * {
 *   toPropertyId?: string;
 *   toLocationId?: string;
 *   evidencePhotoUrl?: string;
 *   notes?: string;
 * }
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

    // Verify ownership
    const existing = await inventoryService.getContainer(id);
    if (!existing) {
      return NextResponse.json({ error: 'Container not found' }, { status: 404 });
    }
    if (existing.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();

    const container = await inventoryService.moveContainer({
      containerId: id,
      toPropertyId: body.toPropertyId,
      toLocationId: body.toLocationId,
      actorId: session.user.id,
      evidencePhotoUrl: body.evidencePhotoUrl,
    });

    return NextResponse.json({ data: container });
  } catch (error) {
    console.error('Error moving container:', error);
    return NextResponse.json({ error: 'Failed to move container' }, { status: 500 });
  }
}

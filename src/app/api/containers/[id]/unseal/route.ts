import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * POST /api/containers/[id]/unseal
 * Unseal a container (allows modifications after arrival)
 */
export async function POST(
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
    const existing = await inventoryService.getContainer(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Container not found' }, { status: 404 });
    }
    if (existing.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const container = await inventoryService.unsealContainer(params.id);

    return NextResponse.json({ data: container });
  } catch (error) {
    console.error('Error unsealing container:', error);
    return NextResponse.json(
      { error: 'Failed to unseal container' },
      { status: 500 }
    );
  }
}

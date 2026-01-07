import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * POST /api/containers/[id]/seal
 * Seal a container (marks it as packed and prevents modifications during move)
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

    const container = await inventoryService.sealContainer(id);

    return NextResponse.json({ data: container });
  } catch (error) {
    console.error('Error sealing container:', error);
    return NextResponse.json({ error: 'Failed to seal container' }, { status: 500 });
  }
}

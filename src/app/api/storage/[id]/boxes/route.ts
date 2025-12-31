import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { storageUnits, boxes } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

// POST /api/storage/[id]/boxes - Create a new box in a storage unit
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: storageUnitId } = await params;
    const body = await request.json();
    const { label, description, notes } = body;

    if (!label) {
      return NextResponse.json(
        { error: 'Label is required' },
        { status: 400 }
      );
    }

    // Verify the storage unit exists and belongs to the user
    const unit = await db.query.storageUnits.findFirst({
      where: and(eq(storageUnits.id, storageUnitId), eq(storageUnits.userId, session.user.id)),
    });

    if (!unit) {
      return NextResponse.json({ error: 'Storage unit not found' }, { status: 404 });
    }

    const [box] = await db
      .insert(boxes)
      .values({
        storageUnitId,
        label,
        description: description || null,
        notes: notes || null,
      })
      .returning();

    return NextResponse.json(box, { status: 201 });
  } catch (error) {
    console.error('Box creation error:', error);
    return NextResponse.json(
      { error: 'Failed to create box' },
      { status: 500 }
    );
  }
}

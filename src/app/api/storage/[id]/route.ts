import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { storageUnits } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

// GET /api/storage/[id] - Get a specific storage unit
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

    const unit = await db.query.storageUnits.findFirst({
      where: and(eq(storageUnits.id, id), eq(storageUnits.userId, session.user.id)),
      with: {
        boxes: {
          orderBy: (boxes, { asc }) => [asc(boxes.label)],
        },
      },
    });

    if (!unit) {
      return NextResponse.json({ error: 'Storage unit not found' }, { status: 404 });
    }

    return NextResponse.json(unit);
  } catch (error) {
    console.error('Storage unit fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch storage unit' },
      { status: 500 }
    );
  }
}

// PATCH /api/storage/[id] - Update a storage unit
export async function PATCH(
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
    const { name, facility, address, unitNumber, notes } = body;

    const [updatedUnit] = await db
      .update(storageUnits)
      .set({
        ...(name !== undefined && { name }),
        ...(facility !== undefined && { facility }),
        ...(address !== undefined && { address }),
        ...(unitNumber !== undefined && { unitNumber }),
        ...(notes !== undefined && { notes }),
        updatedAt: new Date(),
      })
      .where(and(eq(storageUnits.id, id), eq(storageUnits.userId, session.user.id)))
      .returning();

    if (!updatedUnit) {
      return NextResponse.json({ error: 'Storage unit not found' }, { status: 404 });
    }

    return NextResponse.json(updatedUnit);
  } catch (error) {
    console.error('Storage unit update error:', error);
    return NextResponse.json(
      { error: 'Failed to update storage unit' },
      { status: 500 }
    );
  }
}

// DELETE /api/storage/[id] - Delete a storage unit
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const [deletedUnit] = await db
      .delete(storageUnits)
      .where(and(eq(storageUnits.id, id), eq(storageUnits.userId, session.user.id)))
      .returning();

    if (!deletedUnit) {
      return NextResponse.json({ error: 'Storage unit not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Storage unit deleted successfully' });
  } catch (error) {
    console.error('Storage unit deletion error:', error);
    return NextResponse.json(
      { error: 'Failed to delete storage unit' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { boxes } from '@/db/schema';
import { eq } from 'drizzle-orm';

// PATCH /api/boxes/[id] - Update a box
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
    const { label, description, notes } = body;

    // Get the box with its storage unit to verify ownership
    const box = await db.query.boxes.findFirst({
      where: eq(boxes.id, id),
      with: { storageUnit: true },
    });

    if (!box || box.storageUnit.userId !== session.user.id) {
      return NextResponse.json({ error: 'Box not found' }, { status: 404 });
    }

    const [updatedBox] = await db
      .update(boxes)
      .set({
        ...(label !== undefined && { label }),
        ...(description !== undefined && { description }),
        ...(notes !== undefined && { notes }),
        updatedAt: new Date(),
      })
      .where(eq(boxes.id, id))
      .returning();

    return NextResponse.json(updatedBox);
  } catch (error) {
    console.error('Box update error:', error);
    return NextResponse.json(
      { error: 'Failed to update box' },
      { status: 500 }
    );
  }
}

// DELETE /api/boxes/[id] - Delete a box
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

    // Get the box with its storage unit to verify ownership
    const box = await db.query.boxes.findFirst({
      where: eq(boxes.id, id),
      with: { storageUnit: true },
    });

    if (!box || box.storageUnit.userId !== session.user.id) {
      return NextResponse.json({ error: 'Box not found' }, { status: 404 });
    }

    const [deletedBox] = await db
      .delete(boxes)
      .where(eq(boxes.id, id))
      .returning();

    return NextResponse.json({ message: 'Box deleted successfully' });
  } catch (error) {
    console.error('Box deletion error:', error);
    return NextResponse.json(
      { error: 'Failed to delete box' },
      { status: 500 }
    );
  }
}

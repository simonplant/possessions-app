import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { rooms, homes } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

// PATCH /api/rooms/[id] - Update a room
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
    const { name, floor, notes } = body;

    // Get the room with its home to verify ownership
    const room = await db.query.rooms.findFirst({
      where: eq(rooms.id, id),
      with: { home: true },
    });

    if (!room || room.home.userId !== session.user.id) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const [updatedRoom] = await db
      .update(rooms)
      .set({
        ...(name !== undefined && { name }),
        ...(floor !== undefined && { floor }),
        ...(notes !== undefined && { notes }),
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, id))
      .returning();

    return NextResponse.json(updatedRoom);
  } catch (error) {
    console.error('Room update error:', error);
    return NextResponse.json(
      { error: 'Failed to update room' },
      { status: 500 }
    );
  }
}

// DELETE /api/rooms/[id] - Delete a room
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

    // Get the room with its home to verify ownership
    const room = await db.query.rooms.findFirst({
      where: eq(rooms.id, id),
      with: { home: true },
    });

    if (!room || room.home.userId !== session.user.id) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const [deletedRoom] = await db
      .delete(rooms)
      .where(eq(rooms.id, id))
      .returning();

    return NextResponse.json({ message: 'Room deleted successfully' });
  } catch (error) {
    console.error('Room deletion error:', error);
    return NextResponse.json(
      { error: 'Failed to delete room' },
      { status: 500 }
    );
  }
}

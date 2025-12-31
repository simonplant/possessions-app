import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { homes } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

// GET /api/homes/[id] - Get a specific home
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

    const home = await db.query.homes.findFirst({
      where: and(eq(homes.id, id), eq(homes.userId, session.user.id)),
      with: {
        rooms: {
          orderBy: (rooms, { asc }) => [asc(rooms.name)],
        },
      },
    });

    if (!home) {
      return NextResponse.json({ error: 'Home not found' }, { status: 404 });
    }

    return NextResponse.json(home);
  } catch (error) {
    console.error('Home fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch home' },
      { status: 500 }
    );
  }
}

// PATCH /api/homes/[id] - Update a home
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
    const { name, address, type, notes } = body;

    const [updatedHome] = await db
      .update(homes)
      .set({
        ...(name !== undefined && { name }),
        ...(address !== undefined && { address }),
        ...(type !== undefined && { type }),
        ...(notes !== undefined && { notes }),
        updatedAt: new Date(),
      })
      .where(and(eq(homes.id, id), eq(homes.userId, session.user.id)))
      .returning();

    if (!updatedHome) {
      return NextResponse.json({ error: 'Home not found' }, { status: 404 });
    }

    return NextResponse.json(updatedHome);
  } catch (error) {
    console.error('Home update error:', error);
    return NextResponse.json(
      { error: 'Failed to update home' },
      { status: 500 }
    );
  }
}

// DELETE /api/homes/[id] - Delete a home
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

    const [deletedHome] = await db
      .delete(homes)
      .where(and(eq(homes.id, id), eq(homes.userId, session.user.id)))
      .returning();

    if (!deletedHome) {
      return NextResponse.json({ error: 'Home not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Home deleted successfully' });
  } catch (error) {
    console.error('Home deletion error:', error);
    return NextResponse.json(
      { error: 'Failed to delete home' },
      { status: 500 }
    );
  }
}

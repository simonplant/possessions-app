import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { homes, rooms } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

// POST /api/homes/[id]/rooms - Create a new room in a home
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: homeId } = await params;
    const body = await request.json();
    const { name, floor, notes } = body;

    if (!name) {
      return NextResponse.json(
        { error: 'Name is required' },
        { status: 400 }
      );
    }

    // Verify the home exists and belongs to the user
    const home = await db.query.homes.findFirst({
      where: and(eq(homes.id, homeId), eq(homes.userId, session.user.id)),
    });

    if (!home) {
      return NextResponse.json({ error: 'Home not found' }, { status: 404 });
    }

    const [room] = await db
      .insert(rooms)
      .values({
        homeId,
        name,
        floor: floor || null,
        notes: notes || null,
      })
      .returning();

    return NextResponse.json(room, { status: 201 });
  } catch (error) {
    console.error('Room creation error:', error);
    return NextResponse.json(
      { error: 'Failed to create room' },
      { status: 500 }
    );
  }
}

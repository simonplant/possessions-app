import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { homes } from '@/db/schema';
import { eq } from 'drizzle-orm';

// GET /api/homes - List all homes for the current user
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userHomes = await db.query.homes.findMany({
      where: eq(homes.userId, session.user.id),
      orderBy: (homes, { desc }) => [desc(homes.createdAt)],
      with: {
        rooms: true,
      },
    });

    return NextResponse.json(userHomes);
  } catch (error) {
    console.error('Homes fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch homes' },
      { status: 500 }
    );
  }
}

// POST /api/homes - Create a new home
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { name, address, type, notes } = body;

    if (!name) {
      return NextResponse.json(
        { error: 'Name is required' },
        { status: 400 }
      );
    }

    const [home] = await db
      .insert(homes)
      .values({
        userId: session.user.id,
        name,
        address: address || null,
        type: type || 'house',
        notes: notes || null,
      })
      .returning();

    return NextResponse.json(home, { status: 201 });
  } catch (error) {
    console.error('Home creation error:', error);
    return NextResponse.json(
      { error: 'Failed to create home' },
      { status: 500 }
    );
  }
}

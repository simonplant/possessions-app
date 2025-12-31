import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { storageUnits } from '@/db/schema';
import { eq } from 'drizzle-orm';

// GET /api/storage - List all storage units for the current user
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const units = await db.query.storageUnits.findMany({
      where: eq(storageUnits.userId, session.user.id),
      orderBy: (storageUnits, { desc }) => [desc(storageUnits.createdAt)],
      with: {
        boxes: true,
      },
    });

    return NextResponse.json(units);
  } catch (error) {
    console.error('Storage units fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch storage units' },
      { status: 500 }
    );
  }
}

// POST /api/storage - Create a new storage unit
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { name, facility, address, unitNumber, notes } = body;

    if (!name) {
      return NextResponse.json(
        { error: 'Name is required' },
        { status: 400 }
      );
    }

    const [unit] = await db
      .insert(storageUnits)
      .values({
        userId: session.user.id,
        name,
        facility: facility || null,
        address: address || null,
        unitNumber: unitNumber || null,
        notes: notes || null,
      })
      .returning();

    return NextResponse.json(unit, { status: 201 });
  } catch (error) {
    console.error('Storage unit creation error:', error);
    return NextResponse.json(
      { error: 'Failed to create storage unit' },
      { status: 500 }
    );
  }
}

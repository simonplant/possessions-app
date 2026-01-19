import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { items, ItemState } from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { withAuth } from '@/lib/api';

// GET /api/items/drafts - Get all draft items for the authenticated user
export const GET = withAuth(async (_request, { userId }) => {
  const drafts = await db.query.items.findMany({
    where: and(eq(items.userId, userId), eq(items.state, ItemState.DRAFT)),
    with: {
      currentBuilding: true,
      currentLocation: true,
      currentContainer: true,
    },
    orderBy: [desc(items.createdAt)],
  });

  // Calculate if each draft is older than 7 days
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const draftsWithAge = drafts.map((draft) => ({
    ...draft,
    isOld: draft.createdAt < sevenDaysAgo,
    daysOld: Math.floor(
      (Date.now() - draft.createdAt.getTime()) / (1000 * 60 * 60 * 24)
    ),
  }));

  return NextResponse.json({ data: draftsWithAge });
});

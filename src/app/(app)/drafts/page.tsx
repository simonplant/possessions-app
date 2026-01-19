import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items, ItemState } from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { DraftsList } from './DraftsList';

export default async function DraftsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const drafts = await db.query.items.findMany({
    where: and(eq(items.userId, session.user.id), eq(items.state, ItemState.DRAFT)),
    with: {
      currentBuilding: true,
      currentLocation: true,
      currentContainer: true,
    },
    orderBy: [desc(items.createdAt)],
  });

  // Calculate age for each draft
  const now = new Date();
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const nowMs = now.getTime();

  const draftsWithAge = drafts.map((draft) => {
    // Extract AI suggestions from aiExtractedData if available
    const aiData = draft.aiExtractedData as { name?: string; category?: string } | null;
    return {
      id: draft.id,
      name: draft.name,
      category: draft.category,
      description: draft.description,
      photoUrl: draft.images?.[0] || null, // First image as photo
      aiSuggestedName: aiData?.name || null,
      aiSuggestedCategory: aiData?.category || null,
      createdAt: draft.createdAt.toISOString(),
      isOld: draft.createdAt < sevenDaysAgo,
      daysOld: Math.floor((nowMs - draft.createdAt.getTime()) / (1000 * 60 * 60 * 24)),
      currentBuilding: draft.currentBuilding
        ? { id: draft.currentBuilding.id, name: draft.currentBuilding.name }
        : null,
      currentLocation: draft.currentLocation
        ? { id: draft.currentLocation.id, name: draft.currentLocation.name }
        : null,
      currentContainer: draft.currentContainer
        ? { id: draft.currentContainer.id, name: draft.currentContainer.name }
        : null,
    };
  });

  const oldDraftsCount = draftsWithAge.filter((d) => d.isOld).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Draft Items</h1>
        <p className="text-muted-foreground mt-1">
          {drafts.length === 0
            ? 'No draft items to complete'
            : `${drafts.length} ${drafts.length === 1 ? 'item needs' : 'items need'} attention${oldDraftsCount > 0 ? ` (${oldDraftsCount} over 7 days old)` : ''}`}
        </p>
      </div>

      <DraftsList initialDrafts={draftsWithAge} />
    </div>
  );
}

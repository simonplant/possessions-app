import { getHistory } from '@/domain';
import { paged, param, screenUserId, type SearchParams } from '@/lib/screen';
import { History } from '@/components/item/History';
import { Pager } from '@/components/inventory/Pager';

export const metadata = { title: 'Activity' };

/** R13 Activity: every change, newest first, 50 per page; undo any change not already undone (R4). */
export default async function ActivityPage({ searchParams }: { searchParams: SearchParams }) {
  const userId = await screenUserId();
  const cursor = param((await searchParams).cursor);
  const result = await paged(getHistory(userId, { limit: 50, ...(cursor && { cursor }) }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Activity</h1>
      {'error' in result ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm"
        >
          {result.error}
        </p>
      ) : result.data.changes.length ? (
        <>
          <History changes={result.data.changes} />
          <Pager path="/activity" nextCursor={result.data.nextCursor} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No changes yet.</p>
      )}
    </div>
  );
}

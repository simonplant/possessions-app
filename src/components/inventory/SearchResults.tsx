import { coverPhotos, searchItems } from '@/domain';
import { presentItem } from '@/mcp/present';
import { paged } from '@/lib/screen';
import { ItemGrid } from './ItemGrid';
import { Pager } from './Pager';

export const PAGE_SIZE = 60;

/** searchItems as the photo grid with paths and a Next link; a refused cursor is a message. */
export async function SearchResults({
  userId,
  path,
  q,
  cursor,
  placeId,
  empty,
}: {
  userId: string;
  path: string;
  q?: string;
  cursor?: string;
  placeId?: string;
  empty: React.ReactNode;
}) {
  const result = await paged(
    searchItems(userId, {
      ...(q && { query: q }),
      ...(placeId && { placeId }),
      ...(cursor && { cursor }),
      limit: PAGE_SIZE,
    })
  );
  if ('error' in result) {
    return (
      <p
        role="alert"
        className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm"
      >
        {result.error}
      </p>
    );
  }
  const { items, nextCursor } = result.data;
  if (!items.length) return empty;
  const covers = await coverPhotos(
    userId,
    items.map((i) => i.id)
  );
  return (
    <>
      <ItemGrid items={items.map(presentItem)} covers={covers} />
      <Pager path={path} query={{ q }} nextCursor={nextCursor} />
    </>
  );
}

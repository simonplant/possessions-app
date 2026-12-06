import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { coverPhotos, getPlace, listPlaces } from '@/domain';
import type { PlaceKind } from '@/domain/types';
import { placePath, presentItem, presentTree } from '@/mcp/present';
import { found } from '@/lib/screen';
import { ItemGrid } from './ItemGrid';
import { PlaceTree, type PlaceNode } from './PlaceTree';
import { SearchBox } from './SearchBox';
import { SearchResults } from './SearchResults';

/** The node with `id` and its ancestors, outermost first. */
function trail(nodes: PlaceNode[], id: string): PlaceNode[] | undefined {
  for (const n of nodes) {
    if (n.id === id) return [n];
    const below = trail(n.children, id);
    if (below) return [n, ...below];
  }
}

/**
 * R13 Inventory at a place: breadcrumb, child places, the place's own items; `?q=` searches at and
 * beneath it. The URL must name the place as R15 does (kind, and an area's location), else 404 (R2).
 */
export async function PlaceScreen({
  userId,
  id,
  kind,
  locationId,
  q,
  cursor,
}: {
  userId: string;
  id: string;
  kind: PlaceKind;
  locationId?: string;
  q?: string;
  cursor?: string;
}) {
  const at = await found(getPlace(userId, id));
  if (
    at.place.kind !== kind ||
    (kind === 'area' && at.place.parentId !== locationId?.toLowerCase())
  ) {
    notFound();
  }
  const path = trail(presentTree(await listPlaces(userId)), at.place.id);
  if (!path) notFound();
  const here = path[path.length - 1];
  const self = placePath(here);
  const items = at.items.map(presentItem);
  const covers = q
    ? new Map<string, string>()
    : await coverPhotos(
        userId,
        items.map((i) => i.id)
      );

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          <li>
            <Link href="/" className="hover:text-foreground hover:underline">
              Inventory
            </Link>
          </li>
          {path.slice(0, -1).map((p) => (
            <li key={p.id} className="flex items-center gap-1">
              <ChevronRight className="size-3.5" aria-hidden="true" />
              <Link href={placePath(p)} className="hover:text-foreground hover:underline">
                {p.name}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <div>
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{here.kind}</p>
        <h1 className="text-2xl font-semibold break-words">{here.name}</h1>
        <p className="text-sm text-muted-foreground">
          {here.itemCount} {here.itemCount === 1 ? 'item' : 'items'} here and below
        </p>
      </div>
      <SearchBox action={self} q={q} label={`Search in ${here.name}`} />
      {q ? (
        <section aria-labelledby="results-heading" className="space-y-3">
          <h2 id="results-heading" className="text-sm font-medium text-muted-foreground">
            Search results
          </h2>
          <SearchResults
            userId={userId}
            path={self}
            q={q}
            cursor={cursor}
            placeId={here.id}
            empty={
              <p className="text-sm text-muted-foreground">No items here match your search.</p>
            }
          />
        </section>
      ) : (
        <>
          {here.children.length > 0 && (
            <section aria-labelledby="children-heading" className="space-y-2">
              <h2 id="children-heading" className="text-sm font-medium text-muted-foreground">
                Inside
              </h2>
              <PlaceTree nodes={here.children} />
            </section>
          )}
          <section aria-labelledby="items-heading" className="space-y-3">
            <h2 id="items-heading" className="text-sm font-medium text-muted-foreground">
              Items
            </h2>
            {items.length ? (
              <ItemGrid items={items} covers={covers} />
            ) : (
              <p className="text-sm text-muted-foreground">No items directly here.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

import Link from 'next/link';
import { listPlaces } from '@/domain';
import { presentTree } from '@/mcp/present';
import { param, screenUserId, type SearchParams } from '@/lib/screen';
import { PlaceTree } from '@/components/inventory/PlaceTree';
import { SearchBox } from '@/components/inventory/SearchBox';
import { SearchResults } from '@/components/inventory/SearchResults';

export const metadata = { title: 'Inventory' };

/** R13 Inventory: places tree, the most recent items as a photo grid, search with `?q=`. */
export default async function InventoryPage({ searchParams }: { searchParams: SearchParams }) {
  const userId = await screenUserId();
  const sp = await searchParams;
  const q = param(sp.q)?.trim();
  const cursor = param(sp.cursor);
  const tree = presentTree(await listPlaces(userId));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Inventory</h1>
      <SearchBox action="/" q={q} label="Search all items" />
      <div className="grid gap-6 md:grid-cols-[16rem_1fr]">
        <section aria-labelledby="places-heading" className="space-y-2">
          <h2 id="places-heading" className="text-sm font-medium text-muted-foreground">
            Places
          </h2>
          {tree.length ? (
            <PlaceTree nodes={tree} />
          ) : (
            <p className="text-sm text-muted-foreground">No places yet.</p>
          )}
        </section>
        <section aria-labelledby="items-heading" className="min-w-0 space-y-3">
          <h2 id="items-heading" className="text-sm font-medium text-muted-foreground">
            {q ? 'Search results' : 'Recent items'}
          </h2>
          <SearchResults
            userId={userId}
            path="/"
            q={q}
            cursor={cursor}
            empty={
              q ? (
                <p className="text-sm text-muted-foreground">No items match your search.</p>
              ) : (
                <EmptyInventory />
              )
            }
          />
        </section>
      </div>
    </div>
  );
}

function EmptyInventory() {
  return (
    <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
      <p>No items yet.</p>
      <p className="mt-1">
        Your assistant adds and moves items.{' '}
        <Link href="/settings" className="text-primary underline-offset-4 hover:underline">
          Connect one in Settings
        </Link>
        .
      </p>
    </div>
  );
}

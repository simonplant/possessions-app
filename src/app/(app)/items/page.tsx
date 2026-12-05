import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items, type ItemState } from '@/db/schema';
import { eq, ilike, and, or, notInArray, isNull, desc, sql } from 'drizzle-orm';
import { isValidUUID } from '@/lib/uuid-validation';
import Link from 'next/link';
import { PlaceIndex, toItem } from '@/domain/model';
import { ExportButton } from './ExportButton';
import { ItemsList } from './ItemsList';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Search, Filter, X } from 'lucide-react';
import { QuickCaptureWrapper } from '@/components/QuickCaptureWrapper';
import { EmptyState } from '@/components/EmptyState';
import { AddItemButton } from '@/components/AddItemButton';

/** Hidden unless asked for. */
const TERMINAL_STATES: ItemState[] = ['SOLD', 'DONATED', 'DISPOSED'];

const SELECT =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring';

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    state?: string;
    category?: string;
    placeId?: string;
    showArchived?: string;
  }>;
}) {
  const session = await auth();
  if (!session?.user?.id) return null;
  const userId = session.user.id;
  const params = await searchParams;
  const showArchived = params.showArchived === 'true';

  const live = and(eq(items.userId, userId), isNull(items.deletedAt));
  const conditions = [live];
  if (params.search) {
    conditions.push(
      or(ilike(items.name, `%${params.search}%`), ilike(items.description, `%${params.search}%`))
    );
  }
  if (params.state) {
    conditions.push(eq(items.state, params.state as ItemState));
  } else if (!showArchived) {
    conditions.push(notInArray(items.state, TERMINAL_STATES));
  }
  if (params.category) conditions.push(eq(items.category, params.category));
  if (params.placeId && !isValidUUID(params.placeId)) {
    conditions.push(sql`false`);
  } else if (params.placeId) {
    conditions.push(
      or(
        eq(items.currentLocationId, params.placeId),
        eq(items.currentAreaId, params.placeId),
        eq(items.currentContainerId, params.placeId)
      )
    );
  }

  const [idx, rows, allUserItems] = await Promise.all([
    PlaceIndex.load(db, userId),
    db
      .select()
      .from(items)
      .where(and(...conditions))
      .orderBy(desc(items.createdAt)),
    db.select({ category: items.category, state: items.state }).from(items).where(live),
  ]);

  const listed = rows.map((r) => {
    const item = toItem(r, idx);
    return { ...item, value: item.value === null ? null : item.value.toFixed(2) };
  });
  const places = [...idx.byId.keys()]
    .map((id) => ({ id, path: idx.path(id) }))
    .sort((a, b) => a.path.localeCompare(b.path));
  const categories = [...new Set(allUserItems.map((i) => i.category).filter((c) => c !== null))];
  const states = [...new Set(allUserItems.map((i) => i.state))];
  const archivedCount = allUserItems.filter((i) => TERMINAL_STATES.includes(i.state)).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Items</h1>
          <p className="text-muted-foreground mt-1">
            {listed.length} items
            {!showArchived && archivedCount > 0 && (
              <span className="text-muted-foreground/60 ml-2">
                ({archivedCount} archived hidden)
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ExportButton />
          <AddItemButton />
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Filter className="h-4 w-4" />
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form method="GET" className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="search">Search</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="text"
                    name="search"
                    id="search"
                    defaultValue={params.search}
                    placeholder="Search items..."
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <select
                  name="category"
                  id="category"
                  defaultValue={params.category || ''}
                  className={SELECT}
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="state">State</Label>
                <select
                  name="state"
                  id="state"
                  defaultValue={params.state || ''}
                  className={SELECT}
                >
                  <option value="">All States</option>
                  {states.map((state) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="placeId">Place</Label>
                <select
                  name="placeId"
                  id="placeId"
                  defaultValue={params.placeId || ''}
                  className={SELECT}
                >
                  <option value="">Anywhere</option>
                  {places.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.path}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-between items-center pt-2">
              <div>
                {archivedCount > 0 && (
                  <Link
                    href={showArchived ? '/items' : '/items?showArchived=true'}
                    className="text-sm text-primary hover:underline"
                  >
                    {showArchived ? 'Hide archived items' : `Show ${archivedCount} archived items`}
                  </Link>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" asChild>
                  <Link href="/items">
                    <X className="h-4 w-4 mr-2" />
                    Clear
                  </Link>
                </Button>
                <Button type="submit">
                  <Search className="h-4 w-4 mr-2" />
                  Apply
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <ItemsList items={listed} places={places} />

      {listed.length === 0 && (
        <Card className="animate-fade-slide-up">
          <EmptyState
            icon="package"
            title="No items found"
            description={
              params.search || params.state || params.category || params.placeId
                ? 'Try adjusting your filters or search terms.'
                : 'Get started by adding your first item to track.'
            }
            action={{ label: 'Add Item', href: '/items/new', icon: 'plus' }}
          />
        </Card>
      )}

      <QuickCaptureWrapper />
    </div>
  );
}

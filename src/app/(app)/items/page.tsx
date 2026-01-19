import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items, buildings, containers, ItemState } from '@/db/schema';
import { eq, ilike, and, or, notInArray, sql } from 'drizzle-orm';
import Link from 'next/link';
import { ExportButton } from './ExportButton';
import { ItemsList } from './ItemsList';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Package, Plus, Search, Filter, X, FileEdit } from 'lucide-react';
import { QuickCaptureWrapper } from '@/components/QuickCaptureWrapper';

// Terminal states that should be hidden by default
const TERMINAL_STATES: ItemState[] = ['SOLD', 'DONATED', 'DISPOSED'];
// Draft state is special - shown in separate section
const DRAFT_STATE: ItemState = 'DRAFT';

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    state?: string;
    category?: string;
    buildingId?: string;
    locationId?: string;
    containerId?: string;
    showArchived?: string;
  }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  const params = await searchParams;
  const showArchived = params.showArchived === 'true';

  // Build query conditions
  const conditions = [eq(items.userId, userId)];

  if (params.search) {
    // Search name, description, and AI-extracted data (for draft items)
    conditions.push(
      or(
        ilike(items.name, `%${params.search}%`),
        ilike(items.description, `%${params.search}%`),
        // Search in AI-extracted data JSON cast to text
        sql`${items.aiExtractedData}::text ILIKE ${'%' + params.search + '%'}`
      )!
    );
  }

  // Handle state filtering
  const showDrafts = params.state === 'DRAFT';
  if (params.state) {
    conditions.push(eq(items.state, params.state as ItemState));
  } else if (!showArchived) {
    // Exclude both terminal states and drafts from main list (drafts shown separately)
    conditions.push(notInArray(items.state, [...TERMINAL_STATES, DRAFT_STATE]));
  }

  if (params.category) {
    conditions.push(eq(items.category, params.category));
  }

  if (params.buildingId) {
    conditions.push(eq(items.currentBuildingId, params.buildingId));
  }

  if (params.locationId) {
    conditions.push(eq(items.currentLocationId, params.locationId));
  }

  if (params.containerId) {
    conditions.push(eq(items.currentContainerId, params.containerId));
  }

  const allItems = await db.query.items.findMany({
    where: and(...conditions),
    orderBy: (items, { desc }) => [desc(items.createdAt)],
    with: {
      currentBuilding: true,
      currentLocation: true,
      currentContainer: true,
    },
  });

  const allUserItems = await db.query.items.findMany({
    where: eq(items.userId, userId),
  });

  const categories = [...new Set(allUserItems.map((i) => i.category).filter(Boolean))];
  const states = [...new Set(allUserItems.map((i) => i.state).filter(Boolean))];

  const userBuildings = await db.query.buildings.findMany({
    where: eq(buildings.userId, userId),
    with: { locations: true },
  });

  const userContainers = await db.query.containers.findMany({
    where: eq(containers.userId, userId),
  });

  const archivedCount = allUserItems.filter((i) => TERMINAL_STATES.includes(i.state || '')).length;
  const draftCount = allUserItems.filter((i) => i.state === DRAFT_STATE).length;

  // Get drafts for the dedicated section (only when not filtering by state)
  const draftItems = !params.state
    ? await db.query.items.findMany({
        where: and(eq(items.userId, userId), eq(items.state, DRAFT_STATE)),
        orderBy: (items, { desc }) => [desc(items.createdAt)],
        with: {
          currentBuilding: true,
          currentLocation: true,
          currentContainer: true,
        },
      })
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Items</h1>
          <p className="text-muted-foreground mt-1">
            {showDrafts ? (
              <>{allItems.length} drafts</>
            ) : (
              <>
                {allItems.length} items
                {draftCount > 0 && !params.state && (
                  <span className="text-amber-600 ml-1">+ {draftCount} drafts</span>
                )}
              </>
            )}
            {!showArchived && archivedCount > 0 && (
              <span className="text-muted-foreground/60 ml-2">
                ({archivedCount} archived hidden)
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ExportButton />
          <Button asChild>
            <Link href="/items/new">
              <Plus className="h-4 w-4 mr-2" />
              Add Item
            </Link>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Filter className="h-4 w-4" />
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form method="GET" className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat!}>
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
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">All States</option>
                  {states.map((state) => (
                    <option key={state} value={state}>
                      {state!.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="border-l-2 border-blue-500 pl-3 space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Building Location</p>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    name="buildingId"
                    id="buildingId"
                    defaultValue={params.buildingId || ''}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="">Any Building</option>
                    {userBuildings.map((building) => (
                      <option key={building.id} value={building.id}>
                        {building.name}
                      </option>
                    ))}
                  </select>

                  <select
                    name="locationId"
                    id="locationId"
                    defaultValue={params.locationId || ''}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="">Any Location</option>
                    {userBuildings
                      .flatMap((building) => building.locations || [])
                      .map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="border-l-2 border-purple-500 pl-3 space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Container</p>
                <select
                  name="containerId"
                  id="containerId"
                  defaultValue={params.containerId || ''}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">Any Container</option>
                  {userContainers.map((container) => (
                    <option key={container.id} value={container.id}>
                      {container.name}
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

      {/* Drafts Section - only shown when not filtering by state */}
      {draftItems.length > 0 && !params.state && (
        <Card className="border-dashed border-amber-400 bg-amber-50/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2 text-amber-800">
              <FileEdit className="h-4 w-4" />
              Drafts ({draftItems.length})
            </CardTitle>
            <p className="text-sm text-amber-700">
              Items saved with photo only. Click to add details and complete them.
            </p>
          </CardHeader>
          <CardContent className="pt-0">
            <ItemsList items={draftItems} buildings={userBuildings} containers={userContainers} />
          </CardContent>
        </Card>
      )}

      {/* Items List */}
      <ItemsList items={allItems} buildings={userBuildings} containers={userContainers} />

      {allItems.length === 0 && (
        <Card className="p-12">
          <div className="text-center">
            <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No items found</h3>
            <p className="text-muted-foreground mb-6">
              {params.search || params.state || params.category
                ? 'Try adjusting your filters'
                : 'Get started by adding your first item'}
            </p>
            <Button asChild>
              <Link href="/items/new">
                <Plus className="h-4 w-4 mr-2" />
                Add Item
              </Link>
            </Button>
          </div>
        </Card>
      )}

      {/* AI-CAP-001: One-tap AI capture floating action button */}
      <QuickCaptureWrapper />
    </div>
  );
}

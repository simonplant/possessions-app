import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items, properties, containers, ItemState } from '@/db/schema';
import { eq, ilike, and, or, notInArray } from 'drizzle-orm';
import Link from 'next/link';
import { ExportButton } from './ExportButton';
import { ItemsList } from './ItemsList';

// Terminal states that should be hidden by default
const TERMINAL_STATES: ItemState[] = ['SOLD', 'DONATED', 'DISPOSED'];

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    state?: string;
    category?: string;
    propertyId?: string;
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

  // Await searchParams in Next.js 15+
  const params = await searchParams;
  const showArchived = params.showArchived === 'true';

  // Build query conditions
  const conditions = [eq(items.userId, userId)];

  if (params.search) {
    conditions.push(
      or(ilike(items.name, `%${params.search}%`), ilike(items.description, `%${params.search}%`))!
    );
  }

  if (params.state) {
    conditions.push(eq(items.state, params.state as ItemState));
  } else if (!showArchived) {
    // Hide terminal states by default unless specifically filtered or showArchived is true
    conditions.push(notInArray(items.state, TERMINAL_STATES));
  }

  if (params.category) {
    conditions.push(eq(items.category, params.category));
  }

  if (params.propertyId) {
    conditions.push(eq(items.currentPropertyId, params.propertyId));
  }

  if (params.locationId) {
    conditions.push(eq(items.currentLocationId, params.locationId));
  }

  if (params.containerId) {
    conditions.push(eq(items.currentContainerId, params.containerId));
  }

  // Fetch items with location relationships
  const allItems = await db.query.items.findMany({
    where: and(...conditions),
    orderBy: (items, { desc }) => [desc(items.createdAt)],
    with: {
      currentProperty: true,
      currentLocation: true,
      currentContainer: true,
    },
  });

  // Get unique categories and states for filters
  const allUserItems = await db.query.items.findMany({
    where: eq(items.userId, userId),
  });

  const categories = [...new Set(allUserItems.map((i) => i.category).filter(Boolean))];
  const states = [...new Set(allUserItems.map((i) => i.state).filter(Boolean))];

  // Get properties and containers for location filters
  const userProperties = await db.query.properties.findMany({
    where: eq(properties.userId, userId),
    with: { locations: true },
  });

  const userContainers = await db.query.containers.findMany({
    where: eq(containers.userId, userId),
  });

  // Count archived items for display
  const archivedCount = allUserItems.filter((i) => TERMINAL_STATES.includes(i.state || '')).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Items</h1>
          <p className="mt-2 text-gray-600">
            {allItems.length} items found
            {!showArchived && archivedCount > 0 && (
              <span className="text-gray-400 ml-2">
                ({archivedCount} archived hidden)
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <ExportButton />
          <Link
            href="/items/new"
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
          >
            + Add Item
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white shadow rounded-lg p-4">
        <form method="GET" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="search" className="block text-sm font-medium text-gray-700 mb-1">
                Search
              </label>
              <input
                type="text"
                name="search"
                id="search"
                defaultValue={params.search}
                placeholder="Search items..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-1">
                Category
              </label>
              <select
                name="category"
                id="category"
                defaultValue={params.category || ''}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat!}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="state" className="block text-sm font-medium text-gray-700 mb-1">
                State
              </label>
              <select
                name="state"
                id="state"
                defaultValue={params.state || ''}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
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
            <div className="border-l-2 border-blue-500 pl-3">
              <p className="text-xs font-medium text-gray-500 mb-2">🏠 Property Location</p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  name="propertyId"
                  id="propertyId"
                  defaultValue={params.propertyId || ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Any Property</option>
                  {userProperties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </select>

                <select
                  name="locationId"
                  id="locationId"
                  defaultValue={params.locationId || ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Any Location</option>
                  {userProperties
                    .flatMap((prop) => prop.locations || [])
                    .map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="border-l-2 border-purple-500 pl-3">
              <p className="text-xs font-medium text-gray-500 mb-2">📦 Container</p>
              <div>
                <select
                  name="containerId"
                  id="containerId"
                  defaultValue={params.containerId || ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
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
          </div>

          <div className="flex justify-between items-center">
            <div>
              {archivedCount > 0 && (
                <Link
                  href={showArchived ? '/items' : '/items?showArchived=true'}
                  className="text-sm text-blue-600 hover:text-blue-800"
                >
                  {showArchived ? 'Hide archived items' : `Show ${archivedCount} archived items`}
                </Link>
              )}
            </div>
            <div className="flex space-x-2">
              <Link
                href="/items"
                className="px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 hover:bg-gray-50"
              >
                Clear Filters
              </Link>
              <button
                type="submit"
                className="px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Items List */}
      <ItemsList items={allItems} properties={userProperties} containers={userContainers} />

      {allItems.length === 0 && (
        <div className="bg-white shadow rounded-lg p-12 text-center">
          <span className="text-6xl mb-4 block">🔍</span>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No items found</h3>
          <p className="text-gray-500 mb-6">
            {params.search || params.state || params.category
              ? 'Try adjusting your filters'
              : 'Get started by adding your first item'}
          </p>
          <Link
            href="/items/new"
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
          >
            + Add Item
          </Link>
        </div>
      )}
    </div>
  );
}

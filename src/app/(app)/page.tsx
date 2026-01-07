import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items, properties } from '@/db/schema';
import { eq, count, sql } from 'drizzle-orm';
import Link from 'next/link';

export default async function Dashboard() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  // Get stats
  const [itemsCount] = await db
    .select({ count: count() })
    .from(items)
    .where(eq(items.userId, userId));

  const [propertiesCount] = await db
    .select({ count: count() })
    .from(properties)
    .where(eq(properties.userId, userId));

  // Homes count - not currently displayed but available for future use
  // const [homesCount] = await db
  //   .select({ count: count() })
  //   .from(properties)
  //   .where(sql`${properties.userId} = ${userId} AND ${properties.type} = 'home'`);

  const [storageCount] = await db
    .select({ count: count() })
    .from(properties)
    .where(sql`${properties.userId} = ${userId} AND ${properties.type} = 'storage_unit'`);

  // Get all items for detailed stats
  const allItems = await db.query.items.findMany({
    where: eq(items.userId, userId),
    with: {
      currentProperty: true,
      currentLocation: true,
      currentContainer: true,
    },
  });

  // Calculate insights
  const totalValue = allItems.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

  // Items by location
  const itemsInHomes = allItems.filter((item) => item.currentProperty?.type === 'home').length;
  const itemsInStorage = allItems.filter(
    (item) => item.currentProperty?.type === 'storage_unit'
  ).length;
  const itemsUnlocated = allItems.filter((item) => !item.currentPropertyId).length;

  // Items by state
  const stateCounts = allItems.reduce(
    (acc, item) => {
      acc[item.state || 'UNKNOWN'] = (acc[item.state || 'UNKNOWN'] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  // Top categories
  const categoryCounts = allItems.reduce(
    (acc, item) => {
      const cat = item.category || 'Uncategorized';
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const topCategories = Object.entries(categoryCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // Get recent items
  const recentItems = await db.query.items.findMany({
    where: eq(items.userId, userId),
    limit: 5,
    orderBy: (items, { desc }) => [desc(items.createdAt)],
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-2 text-gray-600">
          Welcome back, {session?.user?.name || session?.user?.email}!
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/items"
          className="bg-white overflow-hidden shadow rounded-lg hover:shadow-md transition-shadow"
        >
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-4xl">📦</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Total Items</dt>
                  <dd className="text-3xl font-semibold text-gray-900">{itemsCount.count}</dd>
                </dl>
              </div>
            </div>
          </div>
        </Link>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-4xl">💰</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Total Value</dt>
                  <dd className="text-3xl font-semibold text-gray-900">
                    ${totalValue.toLocaleString()}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <Link
          href="/properties"
          className="bg-white overflow-hidden shadow rounded-lg hover:shadow-md transition-shadow"
        >
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-4xl">🏠</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Properties</dt>
                  <dd className="text-3xl font-semibold text-gray-900">{propertiesCount.count}</dd>
                </dl>
              </div>
            </div>
          </div>
        </Link>

        <Link
          href="/containers"
          className="bg-white overflow-hidden shadow rounded-lg hover:shadow-md transition-shadow"
        >
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-4xl">📦</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Containers</dt>
                  <dd className="text-3xl font-semibold text-gray-900">{storageCount.count}</dd>
                </dl>
              </div>
            </div>
          </div>
        </Link>
      </div>

      {/* Insights Grid */}
      {itemsCount.count > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Location Breakdown */}
          <div className="bg-white shadow rounded-lg p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">Items by Location</h2>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <span className="text-2xl mr-3">🏠</span>
                  <span className="text-sm font-medium text-gray-700">In Homes</span>
                </div>
                <div className="flex items-center">
                  <span className="text-sm font-semibold text-gray-900 mr-2">{itemsInHomes}</span>
                  <span className="text-xs text-gray-500">
                    (
                    {itemsCount.count > 0 ? Math.round((itemsInHomes / itemsCount.count) * 100) : 0}
                    %)
                  </span>
                </div>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full"
                  style={{
                    width: `${itemsCount.count > 0 ? (itemsInHomes / itemsCount.count) * 100 : 0}%`,
                  }}
                ></div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center">
                  <span className="text-2xl mr-3">🗄️</span>
                  <span className="text-sm font-medium text-gray-700">In Storage</span>
                </div>
                <div className="flex items-center">
                  <span className="text-sm font-semibold text-gray-900 mr-2">{itemsInStorage}</span>
                  <span className="text-xs text-gray-500">
                    (
                    {itemsCount.count > 0
                      ? Math.round((itemsInStorage / itemsCount.count) * 100)
                      : 0}
                    %)
                  </span>
                </div>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-purple-600 h-2 rounded-full"
                  style={{
                    width: `${itemsCount.count > 0 ? (itemsInStorage / itemsCount.count) * 100 : 0}%`,
                  }}
                ></div>
              </div>

              {itemsUnlocated > 0 && (
                <>
                  <div className="flex items-center justify-between pt-2">
                    <div className="flex items-center">
                      <span className="text-2xl mr-3">📍</span>
                      <span className="text-sm font-medium text-gray-700">Unlocated</span>
                    </div>
                    <div className="flex items-center">
                      <span className="text-sm font-semibold text-gray-900 mr-2">
                        {itemsUnlocated}
                      </span>
                      <span className="text-xs text-gray-500">
                        (
                        {itemsCount.count > 0
                          ? Math.round((itemsUnlocated / itemsCount.count) * 100)
                          : 0}
                        %)
                      </span>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-gray-400 h-2 rounded-full"
                      style={{
                        width: `${itemsCount.count > 0 ? (itemsUnlocated / itemsCount.count) * 100 : 0}%`,
                      }}
                    ></div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* State Breakdown */}
          <div className="bg-white shadow rounded-lg p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">Items by State</h2>
            <div className="space-y-3">
              {Object.entries(stateCounts)
                .sort((a, b) => b[1] - a[1])
                .map(([state, count]) => {
                  const stateEmoji =
                    state === 'ACTIVE'
                      ? '✅'
                      : state === 'STORED'
                        ? '🗄️'
                        : state === 'PACKED'
                          ? '📦'
                          : state === 'IN_TRANSIT'
                            ? '🚚'
                            : state === 'LOANED'
                              ? '🤝'
                              : state === 'UNKNOWN'
                                ? '❓'
                                : '📌';

                  return (
                    <div key={state}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <span className="text-2xl mr-3">{stateEmoji}</span>
                          <span className="text-sm font-medium text-gray-700 capitalize">
                            {state.replace('_', ' ').toLowerCase()}
                          </span>
                        </div>
                        <div className="flex items-center">
                          <span className="text-sm font-semibold text-gray-900 mr-2">{count}</span>
                          <span className="text-xs text-gray-500">
                            (
                            {itemsCount.count > 0
                              ? Math.round((count / itemsCount.count) * 100)
                              : 0}
                            %)
                          </span>
                        </div>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
                        <div
                          className="bg-green-600 h-2 rounded-full"
                          style={{
                            width: `${itemsCount.count > 0 ? (count / itemsCount.count) * 100 : 0}%`,
                          }}
                        ></div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Top Categories */}
          {topCategories.length > 0 && (
            <div className="bg-white shadow rounded-lg p-6">
              <h2 className="text-lg font-medium text-gray-900 mb-4">Top Categories</h2>
              <div className="space-y-3">
                {topCategories.map(([category, count]) => (
                  <div key={category}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-700">{category}</span>
                      <div className="flex items-center">
                        <span className="text-sm font-semibold text-gray-900 mr-2">{count}</span>
                        <span className="text-xs text-gray-500">
                          ({itemsCount.count > 0 ? Math.round((count / itemsCount.count) * 100) : 0}
                          %)
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
                      <div
                        className="bg-indigo-600 h-2 rounded-full"
                        style={{
                          width: `${itemsCount.count > 0 ? (count / itemsCount.count) * 100 : 0}%`,
                        }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick Actions */}
      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-lg font-medium text-gray-900 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/items/new"
            className="flex items-center justify-center px-4 py-3 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
          >
            + Add Item
          </Link>
          <Link
            href="/properties/new?type=home"
            className="flex items-center justify-center px-4 py-3 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
          >
            + Add Property
          </Link>
          <Link
            href="/containers/new"
            className="flex items-center justify-center px-4 py-3 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
          >
            + Add Container
          </Link>
          <Link
            href="/items?view=upload"
            className="flex items-center justify-center px-4 py-3 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
          >
            📷 Upload Photos
          </Link>
        </div>
      </div>

      {/* Recent Items */}
      {recentItems.length > 0 && (
        <div className="bg-white shadow rounded-lg">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-medium text-gray-900">Recent Items</h2>
          </div>
          <ul className="divide-y divide-gray-200">
            {recentItems.map((item) => (
              <li key={item.id}>
                <Link href={`/items/${item.id}`} className="block hover:bg-gray-50 px-6 py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{item.name}</p>
                      <p className="text-sm text-gray-500 truncate">
                        {item.category || 'Uncategorized'} • {item.state}
                      </p>
                    </div>
                    {item.value && <div className="ml-4 text-sm text-gray-500">${item.value}</div>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="px-6 py-4 border-t border-gray-200">
            <Link href="/items" className="text-sm font-medium text-blue-600 hover:text-blue-500">
              View all items →
            </Link>
          </div>
        </div>
      )}

      {/* Empty state */}
      {itemsCount.count === 0 && (
        <div className="bg-white shadow rounded-lg p-12 text-center">
          <span className="text-6xl mb-4 block">📦</span>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No items yet</h3>
          <p className="text-gray-500 mb-6">Get started by adding your first item to track</p>
          <Link
            href="/items/new"
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
          >
            Add Your First Item
          </Link>
        </div>
      )}
    </div>
  );
}

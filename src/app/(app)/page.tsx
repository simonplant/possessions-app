import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items, homes, storageUnits } from '@/db/schema';
import { eq, count } from 'drizzle-orm';
import Link from 'next/link';

export default async function Dashboard() {
  const session = await auth();
  const userId = session!.user!.id;

  // Get stats
  const [itemsCount] = await db
    .select({ count: count() })
    .from(items)
    .where(eq(items.userId, userId));

  const [homesCount] = await db
    .select({ count: count() })
    .from(homes)
    .where(eq(homes.userId, userId));

  const [storageCount] = await db
    .select({ count: count() })
    .from(storageUnits)
    .where(eq(storageUnits.userId, userId));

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
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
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
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    Total Items
                  </dt>
                  <dd className="text-3xl font-semibold text-gray-900">
                    {itemsCount.count}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </Link>

        <Link
          href="/homes"
          className="bg-white overflow-hidden shadow rounded-lg hover:shadow-md transition-shadow"
        >
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-4xl">🏠</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    Homes
                  </dt>
                  <dd className="text-3xl font-semibold text-gray-900">
                    {homesCount.count}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </Link>

        <Link
          href="/storage"
          className="bg-white overflow-hidden shadow rounded-lg hover:shadow-md transition-shadow"
        >
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-4xl">🗄️</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">
                    Storage Units
                  </dt>
                  <dd className="text-3xl font-semibold text-gray-900">
                    {storageCount.count}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </Link>
      </div>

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
            href="/homes/new"
            className="flex items-center justify-center px-4 py-3 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
          >
            + Add Home
          </Link>
          <Link
            href="/storage/new"
            className="flex items-center justify-center px-4 py-3 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
          >
            + Add Storage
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
                <Link
                  href={`/items/${item.id}`}
                  className="block hover:bg-gray-50 px-6 py-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {item.name}
                      </p>
                      <p className="text-sm text-gray-500 truncate">
                        {item.category || 'Uncategorized'} • {item.status}
                      </p>
                    </div>
                    {item.value && (
                      <div className="ml-4 text-sm text-gray-500">
                        ${item.value}
                      </div>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="px-6 py-4 border-t border-gray-200">
            <Link
              href="/items"
              className="text-sm font-medium text-blue-600 hover:text-blue-500"
            >
              View all items →
            </Link>
          </div>
        </div>
      )}

      {/* Empty state */}
      {itemsCount.count === 0 && (
        <div className="bg-white shadow rounded-lg p-12 text-center">
          <span className="text-6xl mb-4 block">📦</span>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            No items yet
          </h3>
          <p className="text-gray-500 mb-6">
            Get started by adding your first item to track
          </p>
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

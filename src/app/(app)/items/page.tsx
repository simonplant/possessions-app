import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items, homes, storageUnits } from '@/db/schema';
import { eq, ilike, and, or } from 'drizzle-orm';
import Link from 'next/link';
import { ExportButton } from './ExportButton';

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    status?: string;
    category?: string;
    homeId?: string;
    roomId?: string;
    storageId?: string;
    boxId?: string;
  }>;
}) {
  const session = await auth();
  const userId = session!.user!.id;

  // Await searchParams in Next.js 15+
  const params = await searchParams;

  // Build query conditions
  const conditions = [eq(items.userId, userId)];

  if (params.search) {
    conditions.push(
      or(
        ilike(items.name, `%${params.search}%`),
        ilike(items.description, `%${params.search}%`)
      )!
    );
  }

  if (params.status) {
    conditions.push(eq(items.status, params.status as any));
  }

  if (params.category) {
    conditions.push(eq(items.category, params.category));
  }

  if (params.roomId) {
    conditions.push(eq(items.roomId, params.roomId));
  }

  if (params.boxId) {
    conditions.push(eq(items.boxId, params.boxId));
  }

  // Fetch items with location relationships
  const allItems = await db.query.items.findMany({
    where: and(...conditions),
    orderBy: (items, { desc }) => [desc(items.createdAt)],
    with: {
      room: {
        with: { home: true },
      },
      box: {
        with: { storageUnit: true },
      },
    },
  });

  // Get unique categories and statuses for filters
  const allUserItems = await db.query.items.findMany({
    where: eq(items.userId, userId),
  });

  const categories = [...new Set(allUserItems.map((i) => i.category).filter(Boolean))];
  const statuses = [...new Set(allUserItems.map((i) => i.status))];

  // Get homes and storage units for location filters
  const userHomes = await db.query.homes.findMany({
    where: eq(homes.userId, userId),
    with: { rooms: true },
  });

  const userStorage = await db.query.storageUnits.findMany({
    where: eq(storageUnits.userId, userId),
    with: { boxes: true },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Items</h1>
          <p className="mt-2 text-gray-600">{allItems.length} items found</p>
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
              <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-1">
                Status
              </label>
              <select
                name="status"
                id="status"
                defaultValue={params.status || ''}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">All Statuses</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {status.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="border-l-2 border-blue-500 pl-3">
              <p className="text-xs font-medium text-gray-500 mb-2">🏠 Home Location</p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  name="homeId"
                  id="homeId"
                  defaultValue={params.homeId || ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Any Home</option>
                  {userHomes.map((home) => (
                    <option key={home.id} value={home.id}>
                      {home.name}
                    </option>
                  ))}
                </select>

                <select
                  name="roomId"
                  id="roomId"
                  defaultValue={params.roomId || ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Any Room</option>
                  {userHomes.flatMap(home => home.rooms).map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="border-l-2 border-purple-500 pl-3">
              <p className="text-xs font-medium text-gray-500 mb-2">🗄️ Storage Location</p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  name="storageId"
                  id="storageId"
                  defaultValue={params.storageId || ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Any Storage</option>
                  {userStorage.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </select>

                <select
                  name="boxId"
                  id="boxId"
                  defaultValue={params.boxId || ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Any Box</option>
                  {userStorage.flatMap(unit => unit.boxes).map((box) => (
                    <option key={box.id} value={box.id}>
                      {box.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end space-x-2">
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
        </form>
      </div>

      {/* Items List */}
      {allItems.length > 0 ? (
        <div className="bg-white shadow rounded-lg overflow-hidden">
          <ul className="divide-y divide-gray-200">
            {allItems.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/items/${item.id}`}
                  className="block hover:bg-gray-50 px-6 py-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-3">
                        <div className="flex-shrink-0">
                          {item.images && (item.images as string[]).length > 0 ? (
                            <div className="h-12 w-12 bg-gray-200 rounded flex items-center justify-center text-2xl">
                              📷
                            </div>
                          ) : (
                            <div className="h-12 w-12 bg-gray-100 rounded flex items-center justify-center text-2xl">
                              📦
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">
                            {item.name}
                          </p>
                          <div className="flex items-center space-x-2 mt-1">
                            <p className="text-sm text-gray-500 truncate">
                              {item.category || 'Uncategorized'}
                              {item.quantity && ` • Qty: ${item.quantity}`}
                            </p>
                          </div>
                          {(item.room || item.box) && (
                            <div className="flex items-center space-x-1 mt-1">
                              {item.room && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                                  🏠 {item.room.home.name} → {item.room.name}
                                </span>
                              )}
                              {item.box && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800">
                                  🗄️ {item.box.storageUnit.name} → {item.box.label}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="ml-4 flex-shrink-0 flex items-center space-x-4">
                      <div className="text-right">
                        <p className="text-sm font-medium text-gray-900">
                          {item.status.replace('_', ' ')}
                        </p>
                        {item.value && (
                          <p className="text-sm text-gray-500">${item.value}</p>
                        )}
                      </div>
                      <svg
                        className="h-5 w-5 text-gray-400"
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                  {item.description && (
                    <p className="mt-2 text-sm text-gray-600 truncate">
                      {item.description}
                    </p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="bg-white shadow rounded-lg p-12 text-center">
          <span className="text-6xl mb-4 block">🔍</span>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No items found</h3>
          <p className="text-gray-500 mb-6">
            {params.search || params.status || params.category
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

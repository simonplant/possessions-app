import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq, ilike, and, or } from 'drizzle-orm';
import Link from 'next/link';

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string; category?: string }>;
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

  // Fetch items
  const allItems = await db.query.items.findMany({
    where: and(...conditions),
    orderBy: (items, { desc }) => [desc(items.createdAt)],
  });

  // Get unique categories and statuses for filters
  const allUserItems = await db.query.items.findMany({
    where: eq(items.userId, userId),
  });

  const categories = [...new Set(allUserItems.map((i) => i.category).filter(Boolean))];
  const statuses = [...new Set(allUserItems.map((i) => i.status))];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Items</h1>
          <p className="mt-2 text-gray-600">{allItems.length} items found</p>
        </div>
        <Link
          href="/items/new"
          className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
        >
          + Add Item
        </Link>
      </div>

      {/* Filters */}
      <div className="bg-white shadow rounded-lg p-4">
        <form method="GET" className="grid grid-cols-1 gap-4 sm:grid-cols-4">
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

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
            >
              Filter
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
                          <p className="text-sm text-gray-500 truncate">
                            {item.category || 'Uncategorized'}
                            {item.quantity && ` • Qty: ${item.quantity}`}
                          </p>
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

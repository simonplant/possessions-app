import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import Link from 'next/link';

export default async function LoansPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  // Fetch all loaned items
  const loanedItems = await db.query.items.findMany({
    where: and(eq(items.userId, userId), eq(items.state, 'LOANED')),
    orderBy: (items, { asc }) => [asc(items.expectedReturnDate)],
    with: {
      currentBuilding: true,
      currentLocation: true,
    },
  });

  // Check for overdue items
  const today = new Date().toISOString().split('T')[0];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Loaned Items</h1>
          <p className="mt-2 text-gray-600">
            {loanedItems.length} item{loanedItems.length !== 1 ? 's' : ''} currently on loan
          </p>
        </div>
        <Link
          href="/items"
          className="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
        >
          View All Items
        </Link>
      </div>

      {loanedItems.length > 0 ? (
        <div className="bg-white shadow rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Item
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Loaned To
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Loaned Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Expected Return
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loanedItems.map((item) => {
                const isOverdue = item.expectedReturnDate && item.expectedReturnDate < today;
                return (
                  <tr key={item.id} className={isOverdue ? 'bg-red-50' : ''}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        {item.images && (item.images as string[]).length > 0 ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={(item.images as string[])[0]}
                            alt={item.name}
                            className="h-10 w-10 rounded-lg object-cover mr-3"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-lg bg-gray-200 flex items-center justify-center mr-3">
                            <span className="text-gray-400 text-lg">📦</span>
                          </div>
                        )}
                        <div>
                          <Link
                            href={`/items/${item.id}`}
                            className="text-sm font-medium text-gray-900 hover:text-blue-600"
                          >
                            {item.name}
                          </Link>
                          {item.category && (
                            <p className="text-xs text-gray-500">{item.category}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-900">{item.loanedTo}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {item.loanedDate || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {item.expectedReturnDate || 'Not set'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {isOverdue ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                          Overdue
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                          On Loan
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                      <Link
                        href={`/items/${item.id}`}
                        className="text-blue-600 hover:text-blue-900"
                      >
                        View / Return
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white shadow rounded-lg p-12 text-center">
          <span className="text-6xl mb-4 block">🤝</span>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No items on loan</h3>
          <p className="text-gray-500 mb-6">
            When you loan items to friends or family, they&apos;ll appear here for easy tracking.
          </p>
          <Link
            href="/items"
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
          >
            Browse Items
          </Link>
        </div>
      )}
    </div>
  );
}

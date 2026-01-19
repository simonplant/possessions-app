import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and, or, desc } from 'drizzle-orm';
import Link from 'next/link';

export default async function SellingPage({
  searchParams,
}: {
  searchParams: Promise<{ showSold?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;
  const params = await searchParams;
  const showSold = params.showSold === 'true';

  // Fetch listed items (and optionally sold items)
  const conditions = [eq(items.userId, userId)];
  if (showSold) {
    conditions.push(or(eq(items.state, 'LISTED'), eq(items.state, 'SOLD'))!);
  } else {
    conditions.push(eq(items.state, 'LISTED'));
  }

  const listedItems = await db.query.items.findMany({
    where: and(...conditions),
    orderBy: [desc(items.listedAt)],
    with: {
      currentBuilding: true,
      currentLocation: true,
    },
  });

  // Calculate totals
  const activeListings = listedItems.filter((i) => i.state === 'LISTED');
  const soldItems = listedItems.filter((i) => i.state === 'SOLD');
  const totalListingValue = activeListings.reduce(
    (sum, i) => sum + (parseFloat(i.listingPrice || '0') || 0),
    0
  );
  const totalSoldValue = soldItems.reduce(
    (sum, i) => sum + (parseFloat(i.soldPrice || '0') || 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Selling</h1>
          <p className="mt-2 text-muted-foreground">
            {activeListings.length} active listing{activeListings.length !== 1 ? 's' : ''}
            {showSold && soldItems.length > 0 && ` • ${soldItems.length} sold`}
          </p>
        </div>
        <Link
          href="/items"
          className="inline-flex items-center px-4 py-2 border border-border text-sm font-medium rounded-md text-muted-foreground bg-background hover:bg-muted"
        >
          View All Items
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="bg-background overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-2xl">🏷️</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-muted-foreground truncate">Active Listings</dt>
                  <dd className="text-lg font-semibold text-foreground">{activeListings.length}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-background overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-2xl">💰</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-muted-foreground truncate">Total Asking</dt>
                  <dd className="text-lg font-semibold text-foreground">
                    ${totalListingValue.toLocaleString()}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-background overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-2xl">✅</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-muted-foreground truncate">Total Sold</dt>
                  <dd className="text-lg font-semibold text-green-600">
                    ${totalSoldValue.toLocaleString()}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Toggle sold items */}
      <div className="flex justify-end">
        <Link
          href={showSold ? '/selling' : '/selling?showSold=true'}
          className="text-sm text-primary hover:text-blue-800"
        >
          {showSold ? 'Hide sold items' : 'Show sold items'}
        </Link>
      </div>

      {listedItems.length > 0 ? (
        <div className="bg-background shadow rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-muted">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Item
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Platform
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Price
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Listed
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-background divide-y divide-gray-200">
              {listedItems.map((item) => (
                <tr key={item.id} className={item.state === 'SOLD' ? 'bg-green-50' : ''}>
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
                        <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center mr-3">
                          <span className="text-muted-foreground text-lg">📦</span>
                        </div>
                      )}
                      <div>
                        <Link
                          href={`/items/${item.id}`}
                          className="text-sm font-medium text-foreground hover:text-primary"
                        >
                          {item.name}
                        </Link>
                        {item.category && <p className="text-xs text-muted-foreground">{item.category}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm text-foreground">{item.listingPlatform || '-'}</span>
                    {item.listingUrl && (
                      <a
                        href={item.listingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-xs text-primary hover:text-blue-800"
                      >
                        View listing →
                      </a>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {item.state === 'SOLD' ? (
                      <div>
                        <span className="text-sm font-medium text-green-600">
                          ${parseFloat(item.soldPrice || '0').toLocaleString()}
                        </span>
                        <span className="text-xs text-muted-foreground block">
                          (asked ${parseFloat(item.listingPrice || '0').toLocaleString()})
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm text-foreground">
                        ${parseFloat(item.listingPrice || '0').toLocaleString()}
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                    {item.listedAt ? new Date(item.listedAt).toLocaleDateString() : '-'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {item.state === 'SOLD' ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        Sold
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        Listed
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                    <Link href={`/items/${item.id}`} className="text-primary hover:text-blue-900">
                      {item.state === 'SOLD' ? 'View' : 'Manage'}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-background shadow rounded-lg p-12 text-center">
          <span className="text-6xl mb-4 block">🏷️</span>
          <h3 className="text-lg font-medium text-foreground mb-2">No items for sale</h3>
          <p className="text-muted-foreground mb-6">
            List items from your inventory to track sales and see them here.
          </p>
          <Link
            href="/items"
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-primary hover:bg-primary/90"
          >
            Browse Items
          </Link>
        </div>
      )}
    </div>
  );
}

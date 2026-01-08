import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { DeleteItemButton } from './DeleteItemButton';
import { AnalyzeButton } from './AnalyzeButton';
import { ValuationHistory } from './ValuationHistory';
import { ItemActions } from './ItemActions';

export default async function ItemDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  // Await params in Next.js 15+
  const { id } = await params;

  const item = await db.query.items.findFirst({
    where: and(eq(items.id, id), eq(items.userId, userId)),
    with: {
      currentProperty: true,
      currentLocation: {
        with: { property: true },
      },
      currentContainer: {
        with: { currentProperty: true },
      },
    },
  });

  if (!item) {
    notFound();
  }

  const hasImages = Boolean(item.images && (item.images as string[]).length > 0);

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <Link href="/items" className="text-sm text-blue-600 hover:text-blue-500 flex items-center">
          ← Back to items
        </Link>
      </div>

      <div className="bg-white shadow rounded-lg">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{item.name}</h1>
            <p className="mt-1 text-sm text-gray-500">
              Added {new Date(item.createdAt).toLocaleDateString()}
            </p>
          </div>
          <div className="flex space-x-3">
            <AnalyzeButton itemId={item.id} hasImages={hasImages} />
            <Link
              href={`/items/${item.id}/edit`}
              className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Edit
            </Link>
            <DeleteItemButton itemId={item.id} itemName={item.name} />
          </div>
        </div>

        {/* Details */}
        <div className="px-6 py-4">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
            {/* Description */}
            {item.description && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500">Description</dt>
                <dd className="mt-1 text-sm text-gray-900">{item.description}</dd>
              </div>
            )}

            {/* Category */}
            {item.category && (
              <div>
                <dt className="text-sm font-medium text-gray-500">Category</dt>
                <dd className="mt-1 text-sm text-gray-900">{item.category}</dd>
              </div>
            )}

            {/* Sub-category */}
            {item.subCategory && (
              <div>
                <dt className="text-sm font-medium text-gray-500">Sub-category</dt>
                <dd className="mt-1 text-sm text-gray-900">{item.subCategory}</dd>
              </div>
            )}

            {/* State */}
            <div>
              <dt className="text-sm font-medium text-gray-500">State</dt>
              <dd className="mt-1">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                  {(item.state || 'UNKNOWN').replace('_', ' ')}
                </span>
              </dd>
            </div>

            {/* Quantity */}
            {item.quantity && (
              <div>
                <dt className="text-sm font-medium text-gray-500">Quantity</dt>
                <dd className="mt-1 text-sm text-gray-900">{item.quantity}</dd>
              </div>
            )}

            {/* Value */}
            {item.value && (
              <div>
                <dt className="text-sm font-medium text-gray-500">Value</dt>
                <dd className="mt-1 text-sm text-gray-900">${item.value}</dd>
              </div>
            )}

            {/* Location */}
            {(item.currentProperty || item.currentLocation || item.currentContainer) && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500">Location</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {item.currentLocation && (
                    <div className="flex items-center space-x-2">
                      <span>📍</span>
                      <span>
                        {}
                        {(item.currentLocation as unknown as { property?: { name: string } })
                          .property?.name ??
                          item.currentProperty?.name ??
                          'Unknown'}{' '}
                        → {item.currentLocation.name}
                      </span>
                    </div>
                  )}
                  {item.currentContainer && (
                    <div className="flex items-center space-x-2">
                      <span>📦</span>
                      <span>
                        {}
                        {(
                          item.currentContainer as unknown as { currentProperty?: { name: string } }
                        ).currentProperty
                          ? `${(item.currentContainer as unknown as { currentProperty: { name: string } }).currentProperty.name} → `
                          : ''}
                        {item.currentContainer.name}
                      </span>
                    </div>
                  )}
                </dd>
              </div>
            )}

            {/* Destination */}
            {item.destination && (
              <div>
                <dt className="text-sm font-medium text-gray-500">Destination</dt>
                <dd className="mt-1 text-sm text-gray-900">{item.destination}</dd>
              </div>
            )}

            {/* Notes */}
            {item.notes && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500">Notes</dt>
                <dd className="mt-1 text-sm text-gray-900 whitespace-pre-wrap">{item.notes}</dd>
              </div>
            )}

            {/* Images */}
            {item.images && (item.images as string[]).length > 0 && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500 mb-2">Images</dt>
                <dd className="mt-1">
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                    {(item.images as string[]).map((imageUrl, idx) => (
                      <a
                        key={idx}
                        href={imageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group relative aspect-square"
                      >
                        <Image
                          src={imageUrl}
                          alt={`${item.name} - Image ${idx + 1}`}
                          fill
                          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                          className="object-cover rounded-lg border border-gray-300 group-hover:opacity-90 transition-opacity"
                        />
                      </a>
                    ))}
                  </div>
                </dd>
              </div>
            )}

            {/* AI Extracted Data */}
            {item.aiExtractedData && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500">AI Extracted Data</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  <pre className="bg-gray-50 p-3 rounded text-xs overflow-auto">
                    {JSON.stringify(item.aiExtractedData, null, 2)}
                  </pre>
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Metadata */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 text-xs text-gray-500">
            <div>
              <dt className="inline">Created: </dt>
              <dd className="inline">{new Date(item.createdAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt className="inline">Updated: </dt>
              <dd className="inline">{new Date(item.updatedAt).toLocaleString()}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Item Actions */}
      <ItemActions
        itemId={item.id}
        itemState={item.state || 'UNKNOWN'}
        loanedTo={item.loanedTo}
        listingPlatform={item.listingPlatform}
        listingPrice={item.listingPrice}
        currentPropertyId={item.currentPropertyId}
        currentLocationId={item.currentLocationId}
        currentContainerId={item.currentContainerId}
      />

      {/* Valuation History */}
      <ValuationHistory itemId={item.id} currentValue={item.currentValue} />
    </div>
  );
}

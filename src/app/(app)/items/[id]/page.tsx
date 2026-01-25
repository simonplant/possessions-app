import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items, documents } from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { DeleteItemButton } from './DeleteItemButton';
import { AnalyzeButton } from './AnalyzeButton';
import { ValuationHistory } from './ValuationHistory';
import { ItemHistoryTimeline } from './ItemHistoryTimeline';
import { LocationJourneyTimeline } from './LocationJourneyTimeline';
import { ItemActions } from './ItemActions';
import { CompleteDraftButton } from './CompleteDraftButton';
import { DocumentsSection } from './DocumentsSection';
import { ConditionSection } from './ConditionSection';
import { ShareItemButton } from './ShareItemButton';
import { AmazonProductSection } from './AmazonProductSection';
import type { ItemCondition } from '@/db/schema/items';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, MapPin, Package, Edit, UserCircle, FileEdit } from 'lucide-react';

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
      currentLocation: true,
      currentArea: {
        with: { location: true },
      },
      currentContainer: {
        with: { currentLocation: true },
      },
    },
  });

  if (!item) {
    notFound();
  }

  const hasImages = Boolean(item.images && (item.images as string[]).length > 0);

  // Fetch documents for this item
  const itemDocuments = await db.query.documents.findMany({
    where: and(eq(documents.itemId, id), eq(documents.userId, userId)),
    orderBy: desc(documents.createdAt),
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/items" className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back to items
        </Link>
      </Button>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <CardTitle className="text-2xl">{item.name}</CardTitle>
              {item.state === 'DRAFT' && (
                <Badge
                  variant="secondary"
                  className="bg-amber-100 text-amber-800 hover:bg-amber-100 border border-dashed border-amber-400"
                  aria-label="Draft item - needs completion"
                >
                  <FileEdit className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  Draft
                </Badge>
              )}
              {item.state === 'LOANED' && item.loanedTo && (
                <Badge
                  variant="secondary"
                  className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-amber-200"
                  aria-label={`Item is on loan to ${item.loanedTo}`}
                >
                  <UserCircle className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  On loan to {item.loanedTo}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Added {new Date(item.createdAt).toLocaleDateString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {item.state === 'DRAFT' && (
              <CompleteDraftButton itemId={item.id} itemName={item.name} />
            )}
            <ShareItemButton itemId={item.id} itemName={item.name} />
            <AnalyzeButton itemId={item.id} hasImages={hasImages} />
            <Button variant="outline" size="sm" asChild>
              <Link href={`/items/${item.id}/edit`}>
                <Edit className="h-4 w-4 mr-2" />
                Edit
              </Link>
            </Button>
            <DeleteItemButton itemId={item.id} itemName={item.name} />
          </div>
        </CardHeader>

        <CardContent>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
            {item.description && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">Description</dt>
                <dd className="mt-1 text-sm">{item.description}</dd>
              </div>
            )}

            {item.category && (
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Category</dt>
                <dd className="mt-1 text-sm">{item.category}</dd>
              </div>
            )}

            {item.subCategory && (
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Sub-category</dt>
                <dd className="mt-1 text-sm">{item.subCategory}</dd>
              </div>
            )}

            <div>
              <dt className="text-sm font-medium text-muted-foreground">State</dt>
              <dd className="mt-1">
                <Badge
                  variant="secondary"
                  className={
                    item.state === 'SOLD'
                      ? 'bg-green-100 text-green-800'
                      : item.state === 'DONATED'
                        ? 'bg-pink-100 text-pink-800'
                        : item.state === 'DISPOSED'
                          ? 'bg-muted text-foreground'
                          : ''
                  }
                >
                  {(item.state || 'UNKNOWN').replace('_', ' ')}
                </Badge>
              </dd>
            </div>

            {/* Disposal Details - shown for terminal states */}
            {['SOLD', 'DONATED', 'DISPOSED'].includes(item.state || '') && (
              <div className="sm:col-span-2 bg-muted/50 rounded-lg p-4">
                <dt className="text-sm font-medium text-muted-foreground mb-2">Removal Details</dt>
                <dd className="text-sm space-y-1">
                  {item.state === 'SOLD' && item.soldPrice && (
                    <p>
                      <span className="font-medium">Sold for:</span> $
                      {parseFloat(item.soldPrice).toLocaleString()}
                    </p>
                  )}
                  {item.state === 'SOLD' && item.soldAt && (
                    <p>
                      <span className="font-medium">Sold on:</span>{' '}
                      {new Date(item.soldAt).toLocaleDateString()}
                    </p>
                  )}
                  {item.disposalMethod && (
                    <p>
                      <span className="font-medium">Method:</span>{' '}
                      {item.disposalMethod.charAt(0).toUpperCase() + item.disposalMethod.slice(1)}
                    </p>
                  )}
                  {item.disposedAt && (
                    <p>
                      <span className="font-medium">Date:</span>{' '}
                      {new Date(item.disposedAt).toLocaleDateString()}
                    </p>
                  )}
                  {item.disposalNotes && (
                    <p>
                      <span className="font-medium">Notes:</span> {item.disposalNotes}
                    </p>
                  )}
                </dd>
              </div>
            )}

            {item.quantity && (
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Quantity</dt>
                <dd className="mt-1 text-sm">{item.quantity}</dd>
              </div>
            )}

            {item.value && (
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Value</dt>
                <dd className="mt-1 text-sm">${item.value}</dd>
              </div>
            )}

            {(item.currentLocation || item.currentArea || item.currentContainer) && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">Location</dt>
                <dd className="mt-1 text-sm space-y-2">
                  {item.currentArea && (
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-muted-foreground" />
                      <span>
                        {(item.currentArea as unknown as { location?: { name: string } })
                          .location?.name ??
                          item.currentLocation?.name ??
                          'Unknown'}{' '}
                        &rarr; {item.currentArea.name}
                      </span>
                    </div>
                  )}
                  {item.currentContainer && (
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-muted-foreground" />
                      <span>
                        {(
                          item.currentContainer as unknown as { currentLocation?: { name: string } }
                        ).currentLocation
                          ? `${(item.currentContainer as unknown as { currentLocation: { name: string } }).currentLocation.name} → `
                          : ''}
                        {item.currentContainer.name}
                      </span>
                    </div>
                  )}
                </dd>
              </div>
            )}

            {item.destination && (
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Destination</dt>
                <dd className="mt-1 text-sm">{item.destination}</dd>
              </div>
            )}

            {item.notes && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">Notes</dt>
                <dd className="mt-1 text-sm whitespace-pre-wrap">{item.notes}</dd>
              </div>
            )}

            {item.images && (item.images as string[]).length > 0 && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground mb-2">Images</dt>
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
                          className="object-cover rounded-lg border group-hover:opacity-90 transition-opacity"
                        />
                      </a>
                    ))}
                  </div>
                </dd>
              </div>
            )}

            {item.aiExtractedData && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">AI Extracted Data</dt>
                <dd className="mt-1 text-sm">
                  <pre className="bg-muted p-3 rounded text-xs overflow-auto">
                    {JSON.stringify(item.aiExtractedData, null, 2)}
                  </pre>
                </dd>
              </div>
            )}
          </dl>
        </CardContent>

        <div className="px-6 py-4 bg-muted/50 border-t">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 text-xs text-muted-foreground">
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
      </Card>

      {/* Item Actions */}
      <ItemActions
        itemId={item.id}
        itemName={item.name}
        itemState={item.state || 'UNKNOWN'}
        loanedTo={item.loanedTo}
        listingPlatform={item.listingPlatform}
        listingPrice={item.listingPrice}
        currentLocationId={item.currentLocationId ?? undefined}
        currentAreaId={item.currentAreaId ?? undefined}
        currentContainerId={item.currentContainerId ?? undefined}
      />

      {/* Amazon Product Section */}
      <AmazonProductSection
        itemId={item.id}
        itemName={item.name}
        purchasePrice={item.purchasePrice}
        category={item.category}
        amazonAsin={(item.aiExtractedData as Record<string, unknown> | null)?.amazonAsin as string | undefined}
      />

      {/* Documents Section */}
      <DocumentsSection itemId={item.id} initialDocuments={itemDocuments} />

      {/* Condition Tracking */}
      <ConditionSection itemId={item.id} itemName={item.name} currentCondition={item.condition as ItemCondition | null} />

      {/* Valuation History */}
      <ValuationHistory itemId={item.id} currentValue={item.currentValue} />

      {/* Location Journey Timeline */}
      <LocationJourneyTimeline itemId={item.id} />

      {/* Item History Timeline */}
      <ItemHistoryTimeline itemId={item.id} />
    </div>
  );
}

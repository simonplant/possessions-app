import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { TradeInService } from '@/services/trade-in';
import { TRADE_IN_ELIGIBLE_CATEGORIES } from '@/db/schema/trade-in-offers';
import Link from 'next/link';
import { Smartphone, Laptop, Watch, Gamepad2, Camera, ExternalLink } from 'lucide-react';

const tradeInService = new TradeInService(db);

export default async function TradeInPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  // Get eligible items
  const eligibleItems = await tradeInService.findEligibleItems(userId);

  // Calculate potential value
  const totalLowEstimate = eligibleItems.reduce(
    (sum, item) => sum + item.estimatedValueRange.low,
    0
  );
  const totalHighEstimate = eligibleItems.reduce(
    (sum, item) => sum + item.estimatedValueRange.high,
    0
  );

  // Group by device type
  const itemsByDeviceType = eligibleItems.reduce(
    (acc, item) => {
      const deviceType = item.matchedDeviceType || 'Other';
      if (!acc[deviceType]) {
        acc[deviceType] = [];
      }
      acc[deviceType].push(item);
      return acc;
    },
    {} as Record<string, typeof eligibleItems>
  );

  const getDeviceIcon = (deviceType: string) => {
    const type = deviceType.toLowerCase();
    if (type.includes('iphone') || type.includes('galaxy') || type.includes('pixel')) {
      return <Smartphone className="h-5 w-5" />;
    }
    if (type.includes('macbook') || type.includes('laptop') || type.includes('surface')) {
      return <Laptop className="h-5 w-5" />;
    }
    if (type.includes('watch')) {
      return <Watch className="h-5 w-5" />;
    }
    if (type.includes('playstation') || type.includes('xbox') || type.includes('nintendo')) {
      return <Gamepad2 className="h-5 w-5" />;
    }
    if (type.includes('camera')) {
      return <Camera className="h-5 w-5" />;
    }
    return <Smartphone className="h-5 w-5" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Electronics Trade-In</h1>
          <p className="mt-2 text-muted-foreground">
            Compare trade-in values from Apple, Best Buy, and Gazelle
          </p>
        </div>
        <Link
          href="/items?category=Electronics"
          className="inline-flex items-center px-4 py-2 border border-border text-sm font-medium rounded-md text-muted-foreground bg-background hover:bg-muted"
        >
          View All Electronics
        </Link>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="bg-background overflow-hidden shadow rounded-lg border border-border">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Smartphone className="h-8 w-8 text-primary" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-muted-foreground truncate">
                    Eligible Items
                  </dt>
                  <dd className="text-lg font-semibold text-foreground">{eligibleItems.length}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-background overflow-hidden shadow rounded-lg border border-border">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-2xl">💰</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-muted-foreground truncate">
                    Estimated Value (Low)
                  </dt>
                  <dd className="text-lg font-semibold text-foreground">
                    ${totalLowEstimate.toLocaleString()}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-background overflow-hidden shadow rounded-lg border border-border">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <span className="text-2xl">💎</span>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-muted-foreground truncate">
                    Estimated Value (High)
                  </dt>
                  <dd className="text-lg font-semibold text-green-600">
                    ${totalHighEstimate.toLocaleString()}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Trade-In Partners */}
      <div className="bg-background shadow rounded-lg border border-border p-6">
        <h2 className="text-lg font-semibold text-foreground mb-4">Trade-In Partners</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Object.entries(TRADE_IN_ELIGIBLE_CATEGORIES).map(([provider, config]) => (
            <div
              key={provider}
              className="p-4 border border-border rounded-lg hover:border-primary/50 transition-colors"
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center">
                  {provider === 'apple' && <span className="text-xl"></span>}
                  {provider === 'bestbuy' && <span className="text-xl">🏷️</span>}
                  {provider === 'gazelle' && <span className="text-xl">🦎</span>}
                </div>
                <div>
                  <h3 className="font-medium text-foreground">{config.name}</h3>
                  <a
                    href={config.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-primary hover:underline flex items-center gap-1"
                  >
                    Visit site <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Accepts: {config.deviceTypes.slice(0, 5).join(', ')}
                {config.deviceTypes.length > 5 && ` +${config.deviceTypes.length - 5} more`}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Eligible Items List */}
      {eligibleItems.length > 0 ? (
        <div className="space-y-6">
          {Object.entries(itemsByDeviceType).map(([deviceType, deviceItems]) => (
            <div key={deviceType} className="bg-background shadow rounded-lg border border-border">
              <div className="px-6 py-4 border-b border-border flex items-center gap-2">
                {getDeviceIcon(deviceType)}
                <h3 className="text-lg font-semibold text-foreground">{deviceType}</h3>
                <span className="text-sm text-muted-foreground">
                  ({deviceItems.length} item{deviceItems.length !== 1 ? 's' : ''})
                </span>
              </div>
              <div className="divide-y divide-border">
                {deviceItems.map((eligibleItem) => (
                  <div key={eligibleItem.item.id} className="p-4 hover:bg-muted/50">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        {eligibleItem.item.images &&
                        (eligibleItem.item.images as string[]).length > 0 ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={(eligibleItem.item.images as string[])[0]}
                            alt={eligibleItem.item.name}
                            className="h-16 w-16 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="h-16 w-16 rounded-lg bg-muted flex items-center justify-center">
                            {getDeviceIcon(deviceType)}
                          </div>
                        )}
                        <div>
                          <Link
                            href={`/items/${eligibleItem.item.id}`}
                            className="font-medium text-foreground hover:text-primary"
                          >
                            {eligibleItem.item.name}
                          </Link>
                          <div className="text-sm text-muted-foreground">
                            {eligibleItem.item.condition && (
                              <span className="capitalize">{eligibleItem.item.condition} condition</span>
                            )}
                            {eligibleItem.item.currentValue && (
                              <span className="ml-2">
                                • Value: ${parseFloat(eligibleItem.item.currentValue).toLocaleString()}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            {eligibleItem.eligibleProviders.map((provider) => (
                              <span
                                key={provider}
                                className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary capitalize"
                              >
                                {provider}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm text-muted-foreground">Estimated value</div>
                        <div className="text-lg font-semibold text-foreground">
                          ${eligibleItem.estimatedValueRange.low.toLocaleString()} -{' '}
                          ${eligibleItem.estimatedValueRange.high.toLocaleString()}
                        </div>
                        <Link
                          href={`/trade-in/${eligibleItem.item.id}`}
                          className="inline-flex items-center mt-2 px-3 py-1.5 text-sm font-medium text-primary border border-primary rounded-md hover:bg-primary hover:text-primary-foreground transition-colors"
                        >
                          Get Quotes
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-background shadow rounded-lg border border-border p-12 text-center">
          <Smartphone className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium text-foreground mb-2">No eligible electronics found</h3>
          <p className="text-muted-foreground mb-6">
            Add electronics to your inventory to see trade-in values from Apple, Best Buy, and
            Gazelle.
          </p>
          <Link
            href="/items/new?category=Electronics"
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-primary hover:bg-primary/90"
          >
            Add Electronics
          </Link>
        </div>
      )}
    </div>
  );
}

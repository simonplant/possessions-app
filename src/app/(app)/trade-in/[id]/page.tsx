'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  RefreshCw,
  ExternalLink,
  Check,
  X,
  Loader2,
  DollarSign,
  Clock,
  Package,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TRADE_IN_CONDITIONS, TRADE_IN_ELIGIBLE_CATEGORIES } from '@/db/schema/trade-in-offers';
import type { Item, TradeInOffer, TradeInProvider } from '@/db/schema';

interface TradeInData {
  item: Item;
  eligibility: {
    eligible: boolean;
    deviceType: string | null;
    providers: TradeInProvider[];
    reason?: string;
  };
  offers: TradeInOffer[];
  bestOffer: TradeInOffer | null;
  deviceInfo: {
    type: string;
    model: string;
    condition: string;
    storage: string | null;
  } | null;
}

export default function ItemTradeInPage() {
  const params = useParams();
  const router = useRouter();
  const itemId = params.id as string;

  const [data, setData] = useState<TradeInData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCondition, setSelectedCondition] = useState<string>('good');
  const [acceptingOfferId, setAcceptingOfferId] = useState<string | null>(null);
  const [completingOfferId, setCompletingOfferId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const response = await fetch(`/api/items/${itemId}/trade-in`);
      if (!response.ok) {
        throw new Error('Failed to fetch trade-in data');
      }
      const result = await response.json();
      setData(result.data);
      if (result.data.deviceInfo?.condition) {
        setSelectedCondition(result.data.deviceInfo.condition);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleRefreshQuotes = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const response = await fetch(`/api/items/${itemId}/trade-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          condition: selectedCondition,
        }),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch quotes');
      }
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh quotes');
    } finally {
      setRefreshing(false);
    }
  };

  const handleTrackClick = async (offerId: string, tradeInUrl: string) => {
    try {
      await fetch('/api/trade-in/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'click',
          offerId,
          deviceType: window.innerWidth < 768 ? 'mobile' : 'desktop',
          userAgent: navigator.userAgent,
        }),
      });
      // Open the trade-in URL in a new tab
      window.open(tradeInUrl, '_blank', 'noopener,noreferrer');
    } catch {
      // Still open the URL even if tracking fails
      window.open(tradeInUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleAcceptOffer = async (offerId: string) => {
    setAcceptingOfferId(offerId);
    try {
      const response = await fetch('/api/trade-in/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'accept',
          offerId,
        }),
      });
      if (!response.ok) {
        throw new Error('Failed to accept offer');
      }
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept offer');
    } finally {
      setAcceptingOfferId(null);
    }
  };

  const handleCompleteTradeIn = async (offerId: string) => {
    const actualValue = window.prompt(
      'Enter the actual value received (leave blank if same as offer):'
    );
    setCompletingOfferId(offerId);
    try {
      const response = await fetch('/api/trade-in/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete',
          offerId,
          actualValueReceived: actualValue ? parseFloat(actualValue) : undefined,
        }),
      });
      if (!response.ok) {
        throw new Error('Failed to complete trade-in');
      }
      router.push('/trade-in?completed=true');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete trade-in');
    } finally {
      setCompletingOfferId(null);
    }
  };

  const handleDeclineOffer = async (offerId: string) => {
    try {
      await fetch('/api/trade-in/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'decline',
          offerId,
        }),
      });
      await fetchData();
    } catch {
      // Silently fail for decline
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!data || !data.eligibility.eligible) {
    return (
      <div className="space-y-6">
        <Link
          href="/trade-in"
          className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Trade-In
        </Link>
        <Card>
          <CardContent className="p-12 text-center">
            <X className="h-12 w-12 mx-auto text-destructive mb-4" />
            <h3 className="text-lg font-medium text-foreground mb-2">Item Not Eligible</h3>
            <p className="text-muted-foreground">
              {data?.eligibility.reason || 'This item is not eligible for trade-in.'}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { item, offers, bestOffer, deviceInfo, eligibility } = data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            href="/trade-in"
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-foreground">{item.name}</h1>
            <p className="text-muted-foreground">
              Compare trade-in values from {eligibility.providers.length} providers
            </p>
          </div>
        </div>
      </div>

      {/* Item Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-lg">Device Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {item.images && (item.images as string[]).length > 0 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={(item.images as string[])[0]}
                alt={item.name}
                className="w-full h-48 object-cover rounded-lg"
              />
            )}
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Type</span>
                <span className="font-medium">{deviceInfo?.type || eligibility.deviceType}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Model</span>
                <span className="font-medium">{deviceInfo?.model || item.name}</span>
              </div>
              {deviceInfo?.storage && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Storage</span>
                  <span className="font-medium">{deviceInfo.storage}</span>
                </div>
              )}
              {item.currentValue && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Current Value</span>
                  <span className="font-medium">
                    ${parseFloat(item.currentValue).toLocaleString()}
                  </span>
                </div>
              )}
            </div>

            {/* Condition selector */}
            <div className="pt-4 border-t">
              <label className="block text-sm font-medium text-foreground mb-2">
                Device Condition
              </label>
              <Select value={selectedCondition} onValueChange={setSelectedCondition}>
                <SelectTrigger>
                  <SelectValue placeholder="Select condition" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TRADE_IN_CONDITIONS).map(([key, config]) => (
                    <SelectItem key={key} value={key}>
                      <div>
                        <div className="font-medium">{config.label}</div>
                        <div className="text-xs text-muted-foreground">{config.description}</div>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                onClick={handleRefreshQuotes}
                disabled={refreshing}
                className="w-full mt-3"
                variant="outline"
              >
                {refreshing ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Getting Quotes...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Refresh Quotes
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Offers Comparison */}
        <div className="lg:col-span-2 space-y-4">
          {error && (
            <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 text-destructive">
              {error}
            </div>
          )}

          {offers.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center">
                <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium text-foreground mb-2">No Quotes Yet</h3>
                <p className="text-muted-foreground mb-4">
                  Click &ldquo;Refresh Quotes&rdquo; to get trade-in offers from our partners.
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              {bestOffer && (
                <Card className="border-green-500 bg-green-50/50 dark:bg-green-950/20">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-sm font-medium mb-2">
                      <DollarSign className="h-4 w-4" />
                      Best Offer
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-white dark:bg-gray-800 flex items-center justify-center border">
                          {bestOffer.provider === 'apple' && <span className="text-xl"></span>}
                          {bestOffer.provider === 'bestbuy' && <span className="text-xl">🏷️</span>}
                          {bestOffer.provider === 'gazelle' && <span className="text-xl">🦎</span>}
                        </div>
                        <div>
                          <div className="font-medium text-foreground">
                            {TRADE_IN_ELIGIBLE_CATEGORIES[bestOffer.provider].name}
                          </div>
                          <div className="text-sm text-muted-foreground capitalize">
                            {bestOffer.tradeInMethod}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                          ${parseFloat(bestOffer.offerValue).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              <div className="space-y-3">
                {offers.map((offer) => (
                  <Card
                    key={offer.id}
                    className={
                      offer.status === 'accepted'
                        ? 'border-primary'
                        : offer.status !== 'pending'
                          ? 'opacity-60'
                          : ''
                    }
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-12 rounded-lg bg-muted flex items-center justify-center">
                            {offer.provider === 'apple' && <span className="text-xl"></span>}
                            {offer.provider === 'bestbuy' && <span className="text-xl">🏷️</span>}
                            {offer.provider === 'gazelle' && <span className="text-xl">🦎</span>}
                          </div>
                          <div>
                            <div className="font-medium text-foreground">
                              {TRADE_IN_ELIGIBLE_CATEGORIES[offer.provider].name}
                            </div>
                            <div className="text-sm text-muted-foreground capitalize">
                              {offer.tradeInMethod}
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              <Badge variant="outline" className="text-xs">
                                {offer.deviceCondition}
                              </Badge>
                              {offer.status !== 'pending' && (
                                <Badge
                                  variant={offer.status === 'accepted' ? 'default' : 'secondary'}
                                >
                                  {offer.status}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-xl font-bold text-foreground">
                            ${parseFloat(offer.offerValue).toLocaleString()}
                          </div>
                          {offer.expiresAt && (
                            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                              <Clock className="h-3 w-3" />
                              Expires{' '}
                              {new Date(offer.expiresAt).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-2 mt-4 pt-4 border-t">
                        {offer.status === 'pending' && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleTrackClick(offer.id, offer.tradeInUrl || '')
                              }
                            >
                              <ExternalLink className="h-4 w-4 mr-2" />
                              Start Trade-In
                            </Button>
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => handleAcceptOffer(offer.id)}
                              disabled={acceptingOfferId === offer.id}
                            >
                              {acceptingOfferId === offer.id ? (
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              ) : (
                                <Check className="h-4 w-4 mr-2" />
                              )}
                              Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDeclineOffer(offer.id)}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                        {offer.status === 'accepted' && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleTrackClick(offer.id, offer.tradeInUrl || '')
                              }
                            >
                              <ExternalLink className="h-4 w-4 mr-2" />
                              Continue on {TRADE_IN_ELIGIBLE_CATEGORIES[offer.provider].name}
                            </Button>
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => handleCompleteTradeIn(offer.id)}
                              disabled={completingOfferId === offer.id}
                            >
                              {completingOfferId === offer.id ? (
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              ) : (
                                <Check className="h-4 w-4 mr-2" />
                              )}
                              Mark Complete
                            </Button>
                          </>
                        )}
                        {offer.status === 'completed' && (
                          <Badge variant="default" className="bg-green-600">
                            <Check className="h-3 w-3 mr-1" />
                            Completed
                            {offer.actualValueReceived && (
                              <span className="ml-1">
                                - ${parseFloat(offer.actualValueReceived).toLocaleString()} received
                              </span>
                            )}
                          </Badge>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

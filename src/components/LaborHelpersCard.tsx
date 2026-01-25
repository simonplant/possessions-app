'use client';

import { useState, useEffect, useCallback } from 'react';
import { logError } from '@/lib/error-logger';
import {
  Users,
  RefreshCw,
  ExternalLink,
  Check,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Package,
  Scale,
  Clock,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

type LaborProvider = 'hireahelper' | 'dolly' | 'taskrabbit';

type LaborQuote = {
  id: string;
  provider: LaborProvider;
  laborHoursEstimated: string;
  laborersNeeded: number;
  laborerDescription: string;
  hourlyRate: string | null;
  minimumHours: string | null;
  travelFee: string | null;
  totalPrice: string;
  serviceType: string | null;
  serviceDescription: string | null;
  isAvailable: boolean;
  availabilityMessage: string | null;
  bookingUrl: string | null;
  isSelected: boolean;
  expiresAt: string | null;
};

type LaborEstimation = {
  itemCount: number;
  containerCount: number;
  estimatedWeight: number;
  laborHoursEstimated: number;
  laborersNeeded: number;
  confidence: 'low' | 'medium' | 'high';
  breakdown: {
    itemsPerHourPerLaborer: number;
    weightPerHourPerLaborer: number;
    hoursBasedOnItems: number;
    hoursBasedOnWeight: number;
  };
};

type QuoteData = {
  projectId: string;
  estimation: LaborEstimation;
  quotes: LaborQuote[];
  cheapestQuote: LaborQuote | null;
  hasQuotes: boolean;
  fetchedAt?: string;
};

interface LaborHelpersCardProps {
  projectId: string;
  moveDate?: string;
}

const PROVIDER_COLORS: Record<LaborProvider, { bg: string; text: string; border: string }> = {
  hireahelper: { bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200' },
  dolly: { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  taskrabbit: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
};

const PROVIDER_NAMES: Record<LaborProvider, string> = {
  hireahelper: 'HireAHelper',
  dolly: 'Dolly',
  taskrabbit: 'TaskRabbit',
};

const CONFIDENCE_LABELS: Record<string, { text: string; color: string }> = {
  low: { text: 'Low confidence', color: 'text-amber-600' },
  medium: { text: 'Medium confidence', color: 'text-blue-600' },
  high: { text: 'High confidence', color: 'text-green-600' },
};

export function LaborHelpersCard({ projectId, moveDate }: LaborHelpersCardProps) {
  const [data, setData] = useState<QuoteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(true);

  const loadQuotes = useCallback(async () => {
    try {
      const response = await fetch(`/api/moves/${projectId}/labor-quotes`);
      if (!response.ok) throw new Error('Failed to load quotes');
      const result = await response.json();
      setData(result.data);
      setError('');
    } catch (err) {
      setError('Failed to load labor helper quotes');
      logError(err, { componentName: 'LaborHelpersCard', userAction: 'loadQuotes' });
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadQuotes();
  }, [loadQuotes]);

  const fetchNewQuotes = async () => {
    setRefreshing(true);
    try {
      const body: Record<string, string> = {};
      if (moveDate) {
        body.moveDate = moveDate;
      }

      const response = await fetch(`/api/moves/${projectId}/labor-quotes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) throw new Error('Failed to fetch quotes');
      const result = await response.json();
      setData(result.data);
      setError('');
    } catch (err) {
      setError('Failed to fetch labor helper quotes');
      logError(err, { componentName: 'LaborHelpersCard', userAction: 'fetchNewQuotes' });
    } finally {
      setRefreshing(false);
    }
  };

  const handleBookingClick = async (quote: LaborQuote) => {
    try {
      // Track the click
      const response = await fetch(`/api/labor-quotes/${quote.id}/click`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceType: getDeviceType(),
          userAgent: navigator.userAgent,
        }),
      });

      if (response.ok) {
        const result = await response.json();
        // Open booking URL in new tab
        if (result.data.bookingUrl) {
          window.open(result.data.bookingUrl, '_blank', 'noopener,noreferrer');
        }
      } else if (quote.bookingUrl) {
        // Fallback: open URL directly if tracking fails
        window.open(quote.bookingUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      logError(err, { componentName: 'LaborHelpersCard', userAction: 'trackClick' });
      // Fallback: open URL directly
      if (quote.bookingUrl) {
        window.open(quote.bookingUrl, '_blank', 'noopener,noreferrer');
      }
    }
  };

  const selectQuote = async (quoteId: string) => {
    try {
      const response = await fetch(`/api/labor-quotes/${quoteId}`, {
        method: 'PUT',
      });
      if (response.ok) {
        // Reload to show updated selection
        await loadQuotes();
      }
    } catch (err) {
      logError(err, { componentName: 'LaborHelpersCard', userAction: 'selectQuote' });
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (error && !data) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-lg">Moving Labor</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="h-4 w-4" />
            <span className="text-sm">{error}</span>
          </div>
          <Button variant="outline" size="sm" className="mt-4" onClick={loadQuotes}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!data) return null;

  const { estimation, quotes, cheapestQuote, hasQuotes } = data;
  const availableQuotes = quotes.filter((q) => q.isAvailable);
  const confidenceInfo = CONFIDENCE_LABELS[estimation.confidence];

  return (
    <Card>
      <CardHeader className="pb-3">
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center justify-between w-full text-left"
        >
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">Moving Labor</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {cheapestQuote && (
              <Badge variant="secondary" className="bg-green-100 text-green-800">
                From ${parseFloat(cheapestQuote.totalPrice).toFixed(0)}
              </Badge>
            )}
            {expanded ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </div>
        </button>
      </CardHeader>

      {expanded && (
        <CardContent className="space-y-4">
          {/* Labor Estimation Summary */}
          <div className="p-4 bg-primary/5 rounded-lg border border-primary/20">
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-foreground">
                    Estimated: {estimation.laborHoursEstimated} hours with {estimation.laborersNeeded} helpers
                  </span>
                </div>
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Package className="h-3 w-3" />
                    <span>{estimation.itemCount} items</span>
                  </div>
                  {estimation.estimatedWeight > 0 && (
                    <div className="flex items-center gap-1">
                      <Scale className="h-3 w-3" />
                      <span>~{estimation.estimatedWeight.toLocaleString()} lbs</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-primary">{estimation.laborersNeeded}</div>
                <div className="text-xs text-muted-foreground">helpers</div>
                <div className={`text-xs mt-1 ${confidenceInfo.color}`}>{confidenceInfo.text}</div>
              </div>
            </div>
          </div>

          {/* Get Quotes Button */}
          {!hasQuotes && (
            <Button onClick={fetchNewQuotes} disabled={refreshing} className="w-full">
              {refreshing ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  Getting Quotes...
                </>
              ) : (
                <>
                  <Users className="h-4 w-4 mr-2" />
                  Get Helper Quotes
                </>
              )}
            </Button>
          )}

          {/* Quotes List */}
          {hasQuotes && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  {availableQuotes.length} of {quotes.length} available
                </span>
                <Button variant="ghost" size="sm" onClick={fetchNewQuotes} disabled={refreshing}>
                  <RefreshCw className={`h-4 w-4 mr-1 ${refreshing ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
              </div>

              <div className="space-y-3">
                {quotes.map((quote) => {
                  const providerColor = PROVIDER_COLORS[quote.provider];
                  const isCheapest = cheapestQuote?.id === quote.id;

                  return (
                    <div
                      key={quote.id}
                      className={`p-4 rounded-lg border transition-colors ${
                        quote.isSelected
                          ? 'border-primary bg-primary/5'
                          : quote.isAvailable
                            ? `${providerColor.bg} ${providerColor.border}`
                            : 'bg-muted/50 border-muted opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className={`font-semibold ${providerColor.text}`}>
                              {PROVIDER_NAMES[quote.provider]}
                            </span>
                            {isCheapest && quote.isAvailable && (
                              <Badge variant="secondary" className="bg-green-100 text-green-800 text-xs">
                                Best Price
                              </Badge>
                            )}
                            {quote.isSelected && (
                              <Badge variant="secondary" className="bg-primary/20 text-primary text-xs">
                                <Check className="h-3 w-3 mr-1" />
                                Selected
                              </Badge>
                            )}
                            {!quote.isAvailable && (
                              <Badge variant="outline" className="text-muted-foreground text-xs">
                                Unavailable
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">{quote.laborerDescription}</p>

                          {/* Price Breakdown */}
                          <div className="mt-2 text-xs text-muted-foreground space-y-0.5">
                            {quote.hourlyRate && (
                              <div>
                                ${parseFloat(quote.hourlyRate).toFixed(0)}/hr x {quote.laborersNeeded} helpers x{' '}
                                {parseFloat(quote.laborHoursEstimated).toFixed(1)} hrs
                              </div>
                            )}
                            {quote.travelFee && parseFloat(quote.travelFee) > 0 && (
                              <div>Travel fee: ${parseFloat(quote.travelFee).toFixed(2)}</div>
                            )}
                            {quote.minimumHours && (
                              <div className="text-muted-foreground/70">
                                Min {parseFloat(quote.minimumHours).toFixed(0)} hours
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-xl font-bold text-foreground">
                            ${parseFloat(quote.totalPrice).toFixed(0)}
                          </div>
                          <div className="text-xs text-muted-foreground">total est.</div>
                        </div>
                      </div>

                      {/* Actions */}
                      {quote.isAvailable && (
                        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border/50">
                          {!quote.isSelected && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-xs"
                              onClick={() => selectQuote(quote.id)}
                            >
                              <Check className="h-3 w-3 mr-1" />
                              Select
                            </Button>
                          )}
                          {quote.bookingUrl && (
                            <Button
                              variant={quote.isSelected ? 'default' : 'outline'}
                              size="sm"
                              className="text-xs ml-auto"
                              onClick={() => handleBookingClick(quote)}
                            >
                              Book Now
                              <ExternalLink className="h-3 w-3 ml-1" />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-muted-foreground pt-2 border-t">
                Prices are estimates based on your inventory. Click &quot;Book Now&quot; to see final pricing
                on the provider&apos;s website.
              </p>
            </>
          )}
        </CardContent>
      )}
    </Card>
  );
}

function getDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';

  const width = window.innerWidth;
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

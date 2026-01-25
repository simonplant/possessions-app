'use client';

import { useState, useEffect, useCallback } from 'react';
import { logError } from '@/lib/error-logger';
import {
  Shield,
  RefreshCw,
  ExternalLink,
  Check,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  FileText,
  HelpCircle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

type CoverageTier = 'basic' | 'standard' | 'comprehensive' | 'premium';
type TransitInsuranceProvider = 'movinginsurance' | 'reli' | 'aimco';

type InsuredItem = {
  id: string;
  name: string;
  value: number;
  category?: string;
  requiresRider: boolean;
};

type CoverageNeeds = {
  totalInventoryValue: number;
  itemCount: number;
  highValueItemCount: number;
  highValueItems: InsuredItem[];
  recommendedCoverage: number;
  minimumCoverage: number;
};

type MovingInsuranceQuote = {
  id: string;
  provider: TransitInsuranceProvider;
  coverageTier: CoverageTier;
  coverageName: string;
  coverageDescription: string | null;
  totalCoverageAmount: string;
  perItemLimit: string | null;
  deductible: string | null;
  premiumAmount: string;
  premiumRate: string | null;
  includedPerils: string[] | null;
  providerRating: string | null;
  providerReviewCount: number | null;
  isAvailable: boolean;
  isSelected: boolean;
  purchaseUrl: string | null;
  purchasedAt: string | null;
  policyNumber: string | null;
  expiresAt: string | null;
};

type QuoteData = {
  projectId: string;
  coverageNeeds: CoverageNeeds;
  quotes: MovingInsuranceQuote[];
  cheapestQuote: MovingInsuranceQuote | null;
  bestCoverageQuote: MovingInsuranceQuote | null;
  hasQuotes: boolean;
  fetchedAt?: string;
};

interface MovingInsuranceCardProps {
  projectId: string;
  moveDate?: string;
}

const PROVIDER_COLORS: Record<TransitInsuranceProvider, { bg: string; text: string; border: string }> = {
  movinginsurance: { bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200' },
  reli: { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  aimco: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
};

const PROVIDER_NAMES: Record<TransitInsuranceProvider, string> = {
  movinginsurance: 'MovingInsurance.com',
  reli: 'Reli Insurance',
  aimco: 'AIMCO Transit',
};

const TIER_LABELS: Record<CoverageTier, { name: string; color: string }> = {
  basic: { name: 'Basic', color: 'bg-gray-100 text-gray-700' },
  standard: { name: 'Standard', color: 'bg-blue-100 text-blue-700' },
  comprehensive: { name: 'Comprehensive', color: 'bg-purple-100 text-purple-700' },
  premium: { name: 'Premium', color: 'bg-amber-100 text-amber-700' },
};

export function MovingInsuranceCard({ projectId }: MovingInsuranceCardProps) {
  const [data, setData] = useState<QuoteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(true);
  const [selectedTier, setSelectedTier] = useState<CoverageTier | null>(null);

  const loadQuotes = useCallback(async () => {
    try {
      const response = await fetch(`/api/moves/${projectId}/insurance-quotes`);
      if (!response.ok) throw new Error('Failed to load quotes');
      const result = await response.json();
      setData(result.data);
      setError('');
    } catch (err) {
      setError('Failed to load insurance quotes');
      logError(err, { componentName: 'MovingInsuranceCard', userAction: 'loadQuotes' });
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
      const body: Record<string, unknown> = {};
      if (selectedTier) {
        body.coverageTier = selectedTier;
      }

      const response = await fetch(`/api/moves/${projectId}/insurance-quotes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) throw new Error('Failed to fetch quotes');
      const result = await response.json();
      setData(result.data);
      setError('');
    } catch (err) {
      setError('Failed to fetch insurance quotes');
      logError(err, { componentName: 'MovingInsuranceCard', userAction: 'fetchNewQuotes' });
    } finally {
      setRefreshing(false);
    }
  };

  const handlePurchaseClick = async (quote: MovingInsuranceQuote) => {
    try {
      const response = await fetch(
        `/api/moves/${projectId}/insurance-quotes/${quote.id}/click`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceType: getDeviceType(),
            userAgent: navigator.userAgent,
          }),
        }
      );

      if (response.ok) {
        const result = await response.json();
        if (result.data.purchaseUrl) {
          window.open(result.data.purchaseUrl, '_blank', 'noopener,noreferrer');
        }
      } else if (quote.purchaseUrl) {
        window.open(quote.purchaseUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      logError(err, { componentName: 'MovingInsuranceCard', userAction: 'trackClick' });
      if (quote.purchaseUrl) {
        window.open(quote.purchaseUrl, '_blank', 'noopener,noreferrer');
      }
    }
  };

  const selectQuote = async (quoteId: string) => {
    try {
      const response = await fetch(`/api/moves/${projectId}/insurance-quotes/${quoteId}`, {
        method: 'PUT',
      });
      if (response.ok) {
        await loadQuotes();
      }
    } catch (err) {
      logError(err, { componentName: 'MovingInsuranceCard', userAction: 'selectQuote' });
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
            <Shield className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-lg">Moving Insurance</CardTitle>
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

  const { coverageNeeds, quotes, cheapestQuote, hasQuotes } = data;
  const availableQuotes = quotes.filter((q) => q.isAvailable);

  // Group quotes by tier
  const quotesByTier = availableQuotes.reduce(
    (acc, quote) => {
      if (!acc[quote.coverageTier]) acc[quote.coverageTier] = [];
      acc[quote.coverageTier].push(quote);
      return acc;
    },
    {} as Record<CoverageTier, MovingInsuranceQuote[]>
  );

  // Get best quote per tier (cheapest)
  const bestByTier = Object.entries(quotesByTier).reduce(
    (acc, [tier, tierQuotes]) => {
      acc[tier as CoverageTier] = tierQuotes.reduce((min, q) =>
        parseFloat(q.premiumAmount) < parseFloat(min.premiumAmount) ? q : min
      );
      return acc;
    },
    {} as Record<CoverageTier, MovingInsuranceQuote>
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center justify-between w-full text-left"
        >
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-green-600" />
            <CardTitle className="text-lg">Moving Insurance</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {cheapestQuote && (
              <Badge variant="secondary" className="bg-green-100 text-green-800">
                From ${parseFloat(cheapestQuote.premiumAmount).toFixed(0)}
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
          {/* Coverage Needs Summary */}
          <div className="p-4 bg-green-50 rounded-lg border border-green-200">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-green-600" />
                  <span className="font-semibold text-foreground">Coverage Recommendation</span>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  Based on {coverageNeeds.itemCount} items worth $
                  {coverageNeeds.totalInventoryValue.toLocaleString()}
                </p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-green-600">
                  ${coverageNeeds.recommendedCoverage.toLocaleString()}
                </div>
                <div className="text-xs text-muted-foreground">recommended coverage</div>
              </div>
            </div>

            {/* High-value items warning */}
            {coverageNeeds.highValueItemCount > 0 && (
              <div className="mt-3 pt-3 border-t border-green-200">
                <div className="flex items-center gap-2 text-amber-700">
                  <AlertTriangle className="h-4 w-4" />
                  <span className="text-sm font-medium">
                    {coverageNeeds.highValueItemCount} high-value items require itemization
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {coverageNeeds.highValueItems.slice(0, 3).map((item) => (
                    <Badge key={item.id} variant="outline" className="text-xs">
                      {item.name} (${item.value.toLocaleString()})
                    </Badge>
                  ))}
                  {coverageNeeds.highValueItems.length > 3 && (
                    <Badge variant="outline" className="text-xs">
                      +{coverageNeeds.highValueItems.length - 3} more
                    </Badge>
                  )}
                </div>
              </div>
            )}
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
                  <Shield className="h-4 w-4 mr-2" />
                  Get Insurance Quotes
                </>
              )}
            </Button>
          )}

          {/* Coverage Tier Tabs */}
          {hasQuotes && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  {availableQuotes.length} quotes available
                </span>
                <Button variant="ghost" size="sm" onClick={fetchNewQuotes} disabled={refreshing}>
                  <RefreshCw className={`h-4 w-4 mr-1 ${refreshing ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
              </div>

              {/* Tier Selection */}
              <div className="flex flex-wrap gap-2">
                {(['basic', 'standard', 'comprehensive', 'premium'] as CoverageTier[]).map(
                  (tier) => {
                    const tierQuote = bestByTier[tier];
                    const tierInfo = TIER_LABELS[tier];
                    const isActive = selectedTier === tier || (!selectedTier && tier === 'standard');

                    return (
                      <button
                        key={tier}
                        onClick={() => setSelectedTier(tier)}
                        className={`flex-1 min-w-[120px] p-3 rounded-lg border transition-colors ${
                          isActive
                            ? 'border-primary bg-primary/5'
                            : 'border-border hover:border-primary/50'
                        }`}
                      >
                        <div className="text-sm font-medium">{tierInfo.name}</div>
                        {tierQuote ? (
                          <div className="text-lg font-bold text-foreground">
                            ${parseFloat(tierQuote.premiumAmount).toFixed(0)}
                          </div>
                        ) : (
                          <div className="text-sm text-muted-foreground">No quotes</div>
                        )}
                      </button>
                    );
                  }
                )}
              </div>

              {/* Quotes for Selected Tier */}
              <div className="space-y-3">
                {(quotesByTier[selectedTier || 'standard'] || []).map((quote) => {
                  const providerColor = PROVIDER_COLORS[quote.provider];
                  const isCheapest =
                    quote.id === bestByTier[selectedTier || 'standard']?.id;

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
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`font-semibold ${providerColor.text}`}>
                              {PROVIDER_NAMES[quote.provider]}
                            </span>
                            {isCheapest && quote.isAvailable && (
                              <Badge
                                variant="secondary"
                                className="bg-green-100 text-green-800 text-xs"
                              >
                                Best Price
                              </Badge>
                            )}
                            {quote.isSelected && (
                              <Badge
                                variant="secondary"
                                className="bg-primary/20 text-primary text-xs"
                              >
                                <Check className="h-3 w-3 mr-1" />
                                Selected
                              </Badge>
                            )}
                            {quote.purchasedAt && (
                              <Badge
                                variant="secondary"
                                className="bg-green-100 text-green-800 text-xs"
                              >
                                <FileText className="h-3 w-3 mr-1" />
                                Purchased
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            {quote.coverageDescription || quote.coverageName}
                          </p>

                          {/* Coverage Details */}
                          <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                            <div>
                              Coverage: ${parseFloat(quote.totalCoverageAmount).toLocaleString()}
                            </div>
                            {quote.deductible && (
                              <div>Deductible: ${parseFloat(quote.deductible).toFixed(0)}</div>
                            )}
                            {quote.perItemLimit && (
                              <div>
                                Per-item limit: ${parseFloat(quote.perItemLimit).toLocaleString()}
                              </div>
                            )}
                            {quote.providerRating && (
                              <div>
                                Rating: {parseFloat(quote.providerRating).toFixed(1)} ★ (
                                {quote.providerReviewCount} reviews)
                              </div>
                            )}
                          </div>

                          {/* Included Perils */}
                          {quote.includedPerils && quote.includedPerils.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {quote.includedPerils.slice(0, 4).map((peril) => (
                                <Badge
                                  key={peril}
                                  variant="outline"
                                  className="text-xs bg-white"
                                >
                                  {peril}
                                </Badge>
                              ))}
                              {quote.includedPerils.length > 4 && (
                                <Badge variant="outline" className="text-xs bg-white">
                                  +{quote.includedPerils.length - 4} more
                                </Badge>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="text-right ml-4">
                          <div className="text-xl font-bold text-foreground">
                            ${parseFloat(quote.premiumAmount).toFixed(2)}
                          </div>
                          <div className="text-xs text-muted-foreground">premium</div>
                        </div>
                      </div>

                      {/* Actions */}
                      {quote.isAvailable && !quote.purchasedAt && (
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
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-xs"
                            onClick={() => {
                              window.location.href = `/api/moves/${projectId}/insurance-quotes/${quote.id}/claim-guidance`;
                            }}
                          >
                            <HelpCircle className="h-3 w-3 mr-1" />
                            Claim Info
                          </Button>
                          {quote.purchaseUrl && (
                            <Button
                              variant={quote.isSelected ? 'default' : 'outline'}
                              size="sm"
                              className="text-xs ml-auto"
                              onClick={() => handlePurchaseClick(quote)}
                            >
                              Get Coverage
                              <ExternalLink className="h-3 w-3 ml-1" />
                            </Button>
                          )}
                        </div>
                      )}

                      {/* Purchased policy info */}
                      {quote.purchasedAt && quote.policyNumber && (
                        <div className="mt-3 pt-3 border-t border-border/50">
                          <div className="text-sm">
                            <span className="text-muted-foreground">Policy #: </span>
                            <span className="font-mono">{quote.policyNumber}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-muted-foreground pt-2 border-t">
                Transit insurance protects your belongings during the move. Coverage begins when
                items are loaded and ends upon delivery. Click &quot;Get Coverage&quot; to
                purchase directly from the provider.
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

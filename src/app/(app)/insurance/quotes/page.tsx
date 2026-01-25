'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Shield,
  DollarSign,
  Star,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Check,
  ChevronDown,
  ChevronUp,
  Building,
  Home,
  Info,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';

interface CoverageSummary {
  totalValue: number;
  itemCount: number;
  highValueItemCount: number;
  highValueItems: Array<{
    id: string;
    name: string;
    value: number;
    category?: string;
    requiresRider: boolean;
  }>;
  categoryBreakdown: Array<{
    category: string;
    count: number;
    totalValue: number;
  }>;
  locationBreakdown: Array<{
    locationId: string;
    locationName: string;
    itemCount: number;
    totalValue: number;
  }>;
  recommendedCoverage: number;
}

interface Quote {
  id: string;
  provider: string;
  coverageType: string;
  coverageLevel: string;
  coverageName: string;
  coverageDescription: string;
  personalPropertyCoverage: string;
  liabilityCoverage: string;
  deductible: string;
  premiumMonthly: string;
  premiumAnnual: string;
  includedCoverages: string[];
  excludedPerils: string[];
  ridersAvailable: Array<{
    name: string;
    description: string;
    additionalPremium: number;
  }>;
  scheduledItemsLimit: string;
  providerRating: string | null;
  providerReviewCount: number | null;
  isAvailable: boolean;
  isSelected: boolean;
  purchaseUrl: string | null;
  expiresAt: string | null;
}

interface QuoteComparison {
  coverageSummary: CoverageSummary;
  quotes: Quote[];
  cheapestQuote: Quote | null;
  bestCoverageQuote: Quote | null;
  bestRatedQuote: Quote | null;
  hasQuotes: boolean;
  fetchedAt: string;
}

type CoverageType = 'renters' | 'homeowners' | 'condo';

const COVERAGE_TYPE_LABELS: Record<CoverageType, { label: string; icon: typeof Home }> = {
  renters: { label: 'Renters Insurance', icon: Building },
  homeowners: { label: 'Homeowners Insurance', icon: Home },
  condo: { label: 'Condo Insurance', icon: Building },
};

const PROVIDER_COLORS: Record<string, string> = {
  lemonade: 'bg-pink-100 text-pink-800 dark:bg-pink-900/30 dark:text-pink-300',
  statefarm: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  progressive: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  allstate: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300',
};

export default function InsuranceQuotesPage() {
  const router = useRouter();
  const [comparison, setComparison] = useState<QuoteComparison | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [expandedQuote, setExpandedQuote] = useState<string | null>(null);

  // Form state
  const [coverageType, setCoverageType] = useState<CoverageType>('renters');
  const [zipCode, setZipCode] = useState('');
  const [state, setState] = useState('');

  // Load existing quotes
  const loadQuotes = useCallback(async () => {
    try {
      const response = await fetch('/api/insurance/quotes');
      const { data } = await response.json();
      setComparison(data);

      // Show form if no quotes exist
      if (!data || !data.hasQuotes) {
        setShowForm(true);
      }
    } catch (_error) {
      toast.error('Failed to load quotes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuotes();
  }, [loadQuotes]);

  // Fetch new quotes
  const fetchQuotes = async () => {
    if (!zipCode || zipCode.length !== 5) {
      toast.error('Please enter a valid 5-digit zip code');
      return;
    }

    setFetching(true);
    try {
      const response = await fetch('/api/insurance/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          coverageType,
          zipCode,
          state: state || undefined,
        }),
      });

      if (!response.ok) {
        const { error } = await response.json();
        throw new Error(error || 'Failed to fetch quotes');
      }

      const { data } = await response.json();
      setComparison(data);
      setShowForm(false);
      toast.success(`Found ${data.quotes.length} quotes!`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to fetch quotes');
    } finally {
      setFetching(false);
    }
  };

  // Select a quote
  const selectQuote = async (quoteId: string) => {
    try {
      const response = await fetch(`/api/insurance/quotes/${quoteId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'select' }),
      });

      if (!response.ok) throw new Error('Failed to select quote');

      // Refresh quotes
      loadQuotes();
      toast.success('Quote selected');
    } catch (_error) {
      toast.error('Failed to select quote');
    }
  };

  // Track click and redirect to purchase
  const handlePurchaseClick = async (quote: Quote) => {
    try {
      const response = await fetch(`/api/insurance/quotes/${quote.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'click' }),
      });

      if (!response.ok) throw new Error('Failed to track click');

      const { data } = await response.json();

      // Open purchase URL in new tab
      if (data.purchaseUrl) {
        window.open(data.purchaseUrl, '_blank');
      }
    } catch (_error) {
      toast.error('Failed to open purchase link');
    }
  };

  // Format currency
  const formatCurrency = (value: string | number) => {
    const num = typeof value === 'string' ? parseFloat(value) : value;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(num);
  };

  // Format monthly price
  const formatMonthly = (value: string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(parseFloat(value));
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Insurance Quotes</h1>
          <p className="mt-1 text-muted-foreground">
            Get personalized quotes based on your inventory
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push('/insurance')}>
            Back to Insurance
          </Button>
          {comparison?.hasQuotes && (
            <Button variant="outline" onClick={() => setShowForm(!showForm)}>
              <RefreshCw className="h-4 w-4 mr-2" />
              New Quote
            </Button>
          )}
        </div>
      </div>

      {/* Quote Request Form */}
      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Get Insurance Quotes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="coverageType">Coverage Type</Label>
                <Select
                  value={coverageType}
                  onValueChange={(v) => setCoverageType(v as CoverageType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(COVERAGE_TYPE_LABELS).map(([key, { label }]) => (
                      <SelectItem key={key} value={key}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="zipCode">Zip Code</Label>
                <Input
                  id="zipCode"
                  value={zipCode}
                  onChange={(e) => setZipCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                  placeholder="12345"
                  maxLength={5}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="state">State (Optional)</Label>
                <Input
                  id="state"
                  value={state}
                  onChange={(e) => setState(e.target.value.toUpperCase().slice(0, 2))}
                  placeholder="CA"
                  maxLength={2}
                />
              </div>
            </div>

            <div className="flex items-center gap-4 pt-2">
              <Button onClick={fetchQuotes} disabled={fetching || zipCode.length !== 5}>
                {fetching ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Getting Quotes...
                  </>
                ) : (
                  <>
                    <Shield className="h-4 w-4 mr-2" />
                    Get Quotes
                  </>
                )}
              </Button>
              <p className="text-sm text-muted-foreground">
                We&apos;ll calculate recommended coverage based on your inventory
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Coverage Summary */}
      {comparison?.coverageSummary && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Your Inventory Coverage Needs
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center p-4 bg-muted rounded-lg">
                <p className="text-2xl font-bold">
                  {formatCurrency(comparison.coverageSummary.totalValue)}
                </p>
                <p className="text-sm text-muted-foreground">Total Inventory Value</p>
              </div>
              <div className="text-center p-4 bg-muted rounded-lg">
                <p className="text-2xl font-bold">
                  {formatCurrency(comparison.coverageSummary.recommendedCoverage)}
                </p>
                <p className="text-sm text-muted-foreground">Recommended Coverage</p>
              </div>
              <div className="text-center p-4 bg-muted rounded-lg">
                <p className="text-2xl font-bold">{comparison.coverageSummary.itemCount}</p>
                <p className="text-sm text-muted-foreground">Items</p>
              </div>
              <div className="text-center p-4 bg-muted rounded-lg">
                <p className="text-2xl font-bold text-amber-600">
                  {comparison.coverageSummary.highValueItemCount}
                </p>
                <p className="text-sm text-muted-foreground">High-Value Items</p>
              </div>
            </div>

            {/* High-Value Items Alert */}
            {comparison.coverageSummary.highValueItemCount > 0 && (
              <div className="mt-4 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-amber-800 dark:text-amber-200">
                      {comparison.coverageSummary.highValueItemCount} item(s) may need scheduled
                      coverage
                    </p>
                    <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                      Items over $2,500 typically require separate scheduling for full protection:
                    </p>
                    <ul className="mt-2 space-y-1">
                      {comparison.coverageSummary.highValueItems.slice(0, 3).map((item) => (
                        <li key={item.id} className="text-sm text-amber-700 dark:text-amber-300">
                          {item.name} - {formatCurrency(item.value)}
                        </li>
                      ))}
                      {comparison.coverageSummary.highValueItems.length > 3 && (
                        <li className="text-sm text-amber-600 dark:text-amber-400">
                          ... and {comparison.coverageSummary.highValueItems.length - 3} more
                        </li>
                      )}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Quick Comparison Cards */}
      {comparison?.hasQuotes && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {comparison.cheapestQuote && (
            <Card className="border-green-200 dark:border-green-800">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign className="h-5 w-5 text-green-600" />
                  <span className="font-semibold text-green-600">Lowest Price</span>
                </div>
                <p className="text-2xl font-bold">
                  {formatMonthly(comparison.cheapestQuote.premiumMonthly)}/mo
                </p>
                <p className="text-sm text-muted-foreground capitalize">
                  {comparison.cheapestQuote.provider} - {comparison.cheapestQuote.coverageLevel}
                </p>
              </CardContent>
            </Card>
          )}

          {comparison.bestCoverageQuote && (
            <Card className="border-blue-200 dark:border-blue-800">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 mb-2">
                  <Shield className="h-5 w-5 text-blue-600" />
                  <span className="font-semibold text-blue-600">Best Coverage</span>
                </div>
                <p className="text-2xl font-bold">
                  {formatCurrency(comparison.bestCoverageQuote.personalPropertyCoverage)}
                </p>
                <p className="text-sm text-muted-foreground capitalize">
                  {comparison.bestCoverageQuote.provider} -{' '}
                  {comparison.bestCoverageQuote.coverageLevel}
                </p>
              </CardContent>
            </Card>
          )}

          {comparison.bestRatedQuote && (
            <Card className="border-amber-200 dark:border-amber-800">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 mb-2">
                  <Star className="h-5 w-5 text-amber-500 fill-amber-500" />
                  <span className="font-semibold text-amber-600">Highest Rated</span>
                </div>
                <p className="text-2xl font-bold">
                  {comparison.bestRatedQuote.providerRating}
                  <span className="text-base font-normal text-muted-foreground">/5</span>
                </p>
                <p className="text-sm text-muted-foreground capitalize">
                  {comparison.bestRatedQuote.provider} (
                  {comparison.bestRatedQuote.providerReviewCount?.toLocaleString()} reviews)
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* All Quotes */}
      {comparison?.hasQuotes && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">All Quotes</h2>

          {comparison.quotes
            .filter((q) => q.isAvailable)
            .sort((a, b) => parseFloat(a.premiumMonthly) - parseFloat(b.premiumMonthly))
            .map((quote) => {
              const isExpanded = expandedQuote === quote.id;
              const isCheapest = comparison.cheapestQuote?.id === quote.id;
              const isBestCoverage = comparison.bestCoverageQuote?.id === quote.id;
              const isBestRated = comparison.bestRatedQuote?.id === quote.id;

              return (
                <Card
                  key={quote.id}
                  className={quote.isSelected ? 'ring-2 ring-primary' : ''}
                >
                  <CardContent className="pt-6">
                    {/* Quote Header */}
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge className={PROVIDER_COLORS[quote.provider] || 'bg-gray-100'}>
                              {quote.provider.charAt(0).toUpperCase() + quote.provider.slice(1)}
                            </Badge>
                            <Badge variant="outline">{quote.coverageName}</Badge>
                            {isCheapest && (
                              <Badge className="bg-green-100 text-green-800">Lowest Price</Badge>
                            )}
                            {isBestCoverage && (
                              <Badge className="bg-blue-100 text-blue-800">Best Coverage</Badge>
                            )}
                            {isBestRated && (
                              <Badge className="bg-amber-100 text-amber-800">Highest Rated</Badge>
                            )}
                            {quote.isSelected && (
                              <Badge className="bg-primary text-primary-foreground">
                                <Check className="h-3 w-3 mr-1" />
                                Selected
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            {quote.coverageDescription}
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-2xl font-bold">{formatMonthly(quote.premiumMonthly)}</p>
                        <p className="text-sm text-muted-foreground">per month</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {formatCurrency(quote.premiumAnnual)}/year
                        </p>
                      </div>
                    </div>

                    {/* Quick Stats */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4 pt-4 border-t">
                      <div>
                        <p className="text-sm text-muted-foreground">Coverage</p>
                        <p className="font-semibold">
                          {formatCurrency(quote.personalPropertyCoverage)}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">Deductible</p>
                        <p className="font-semibold">{formatCurrency(quote.deductible)}</p>
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">Liability</p>
                        <p className="font-semibold">{formatCurrency(quote.liabilityCoverage)}</p>
                      </div>
                      {quote.providerRating && (
                        <div>
                          <p className="text-sm text-muted-foreground">Rating</p>
                          <p className="font-semibold flex items-center gap-1">
                            <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                            {quote.providerRating}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Expandable Details */}
                    {isExpanded && (
                      <div className="mt-4 pt-4 border-t space-y-4">
                        <div>
                          <p className="font-medium mb-2">Included Coverages</p>
                          <div className="flex flex-wrap gap-2">
                            {quote.includedCoverages.map((coverage, i) => (
                              <Badge key={i} variant="secondary">
                                <Check className="h-3 w-3 mr-1" />
                                {coverage}
                              </Badge>
                            ))}
                          </div>
                        </div>

                        {quote.excludedPerils.length > 0 && (
                          <div>
                            <p className="font-medium mb-2">Not Included</p>
                            <div className="flex flex-wrap gap-2">
                              {quote.excludedPerils.map((peril, i) => (
                                <Badge key={i} variant="outline" className="text-muted-foreground">
                                  {peril}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}

                        {quote.ridersAvailable && quote.ridersAvailable.length > 0 && (
                          <div>
                            <p className="font-medium mb-2">Available Add-ons</p>
                            <ul className="space-y-2">
                              {quote.ridersAvailable.map((rider, i) => (
                                <li
                                  key={i}
                                  className="flex items-center justify-between text-sm bg-muted p-2 rounded"
                                >
                                  <div>
                                    <p className="font-medium">{rider.name}</p>
                                    <p className="text-muted-foreground">{rider.description}</p>
                                  </div>
                                  <span className="font-semibold">
                                    +${rider.additionalPremium}/mo
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Info className="h-4 w-4" />
                          Per-item limit without scheduling: {formatCurrency(quote.scheduledItemsLimit)}
                        </div>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center justify-between mt-4 pt-4 border-t">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setExpandedQuote(isExpanded ? null : quote.id)}
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-4 w-4 mr-1" />
                            Less Details
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-4 w-4 mr-1" />
                            More Details
                          </>
                        )}
                      </Button>

                      <div className="flex gap-2">
                        {!quote.isSelected && (
                          <Button variant="outline" size="sm" onClick={() => selectQuote(quote.id)}>
                            <Check className="h-4 w-4 mr-1" />
                            Select
                          </Button>
                        )}
                        <Button size="sm" onClick={() => handlePurchaseClick(quote)}>
                          <ExternalLink className="h-4 w-4 mr-1" />
                          Get This Quote
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
        </div>
      )}

      {/* No Quotes Message */}
      {!comparison?.hasQuotes && !showForm && (
        <Card>
          <CardContent className="py-12 text-center">
            <Shield className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No Quotes Yet</h3>
            <p className="text-muted-foreground mb-4">
              Get personalized insurance quotes based on your inventory value.
            </p>
            <Button onClick={() => setShowForm(true)}>
              <Shield className="h-4 w-4 mr-2" />
              Get Quotes
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

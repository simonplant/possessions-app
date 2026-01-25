'use client';

import React, { useState, useCallback, useEffect } from 'react';
import {
  Bluetooth,
  ExternalLink,
  Star,
  Battery,
  Droplets,
  MapPin,
  ChevronRight,
  ChevronDown,
  Package,
  Truck,
  Warehouse,
  Sparkles,
  Info,
  Crown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import type {
  TrackerProduct,
  TrackerRecommendation,
  PairingGuide,
  TrackerUseCase,
  PremiumTrackerFeature,
} from '@/services/tracker-marketplace';

// ============================================
// Types
// ============================================

interface TrackerMarketplaceProps {
  /** Context for recommendations - e.g., moving, storage */
  useCase?: TrackerUseCase;
  /** Container context for personalized recommendations */
  containerContext?: {
    type?: 'box' | 'suitcase' | 'bin' | 'crate' | 'bag' | 'other';
    isForMoving?: boolean;
    isForStorage?: boolean;
    hasValuables?: boolean;
  };
  /** User's device platform */
  platform?: 'ios' | 'android' | 'unknown';
  /** User's subscription tier */
  userTier?: 'free' | 'personal' | 'premium';
  /** Current tracker count for upsell logic */
  trackerCount?: number;
  /** Callback when user clicks a product link */
  onProductClick?: (productId: string, affiliateUrl: string) => void;
  /** Callback when user wants to upgrade */
  onUpgradeClick?: () => void;
  /** Show as compact card (for embedding in container detail) */
  compact?: boolean;
}

interface TrackerProductCardProps {
  product: TrackerProduct;
  reason?: string;
  useCaseBenefit?: string;
  onBuyClick: (productId: string) => void;
  onGuideClick: (trackerType: string) => void;
  isLoading?: boolean;
}

interface PairingGuideDialogProps {
  guide: PairingGuide | null;
  isOpen: boolean;
  onClose: () => void;
}

interface PremiumUpsellProps {
  features: PremiumTrackerFeature[];
  reason: string;
  onUpgrade: () => void;
}

// ============================================
// Helper Functions
// ============================================

function formatPrice(price: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(price);
}

// ============================================
// Sub-Components
// ============================================

/**
 * Individual tracker product card
 */
const TrackerProductCard = React.memo(function TrackerProductCard({
  product,
  reason,
  useCaseBenefit,
  onBuyClick,
  onGuideClick,
  isLoading,
}: TrackerProductCardProps) {
  if (isLoading) {
    return <Skeleton className="h-48 w-full" />;
  }

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-4">
        <div className="flex gap-4">
          {/* Product image placeholder */}
          <div className="w-20 h-20 bg-muted rounded-lg flex items-center justify-center flex-shrink-0">
            <Bluetooth className="h-8 w-8 text-muted-foreground" />
          </div>

          <div className="flex-1 min-w-0">
            {/* Product name and brand */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-medium text-sm leading-tight">{product.name}</h4>
                <p className="text-xs text-muted-foreground">{product.brand}</p>
              </div>
              <Badge variant="secondary" className="text-xs">
                {formatPrice(product.priceUsd)}
              </Badge>
            </div>

            {/* Rating */}
            <div className="flex items-center gap-1 mt-1">
              <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
              <span className="text-xs text-muted-foreground">
                {product.rating} ({product.reviewCount.toLocaleString()} reviews)
              </span>
            </div>

            {/* Reason for recommendation */}
            {reason && (
              <p className="text-xs text-primary mt-2 font-medium">{reason}</p>
            )}

            {/* Key features */}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {product.waterResistant && (
                <Badge variant="outline" className="text-xs py-0 h-5">
                  <Droplets className="h-3 w-3 mr-1" />
                  Water Resistant
                </Badge>
              )}
              <Badge variant="outline" className="text-xs py-0 h-5">
                <Battery className="h-3 w-3 mr-1" />
                {product.batteryLifeMonths}mo battery
              </Badge>
              <Badge variant="outline" className="text-xs py-0 h-5">
                <MapPin className="h-3 w-3 mr-1" />
                {product.rangeMeters}m range
              </Badge>
            </div>
          </div>
        </div>

        {/* Use case benefit */}
        {useCaseBenefit && (
          <div className="mt-3 p-2 bg-primary/5 rounded-lg">
            <p className="text-xs text-muted-foreground">{useCaseBenefit}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 mt-3">
          <Button
            onClick={() => onBuyClick(product.id)}
            className="flex-1 min-h-[44px]"
            size="sm"
          >
            <ExternalLink className="h-4 w-4 mr-2" />
            Buy on Amazon
          </Button>
          <Button
            variant="outline"
            onClick={() => onGuideClick(product.trackerType)}
            className="min-h-[44px]"
            size="sm"
          >
            Setup Guide
          </Button>
        </div>
      </CardContent>
    </Card>
  );
});
TrackerProductCard.displayName = 'TrackerProductCard';

/**
 * Pairing guide dialog
 */
function PairingGuideDialog({ guide, isOpen, onClose }: PairingGuideDialogProps) {
  if (!guide) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bluetooth className="h-5 w-5" />
            {guide.trackerName} Setup Guide
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Estimated time */}
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Info className="h-4 w-4" />
            <span>Estimated time: {guide.estimatedTimeMinutes} minutes</span>
          </div>

          {/* Requirements */}
          <div>
            <h4 className="font-medium text-sm mb-2">Requirements</h4>
            <ul className="space-y-1">
              {guide.requirements.map((req, index) => (
                <li key={index} className="text-sm text-muted-foreground flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-primary rounded-full" />
                  {req}
                </li>
              ))}
            </ul>
          </div>

          {/* Steps */}
          <div>
            <h4 className="font-medium text-sm mb-2">Steps</h4>
            <ol className="space-y-4">
              {guide.steps.map((step) => (
                <li key={step.stepNumber} className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-medium">
                    {step.stepNumber}
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-sm">{step.title}</p>
                    <p className="text-sm text-muted-foreground mt-0.5">{step.description}</p>
                    {step.tip && (
                      <p className="text-xs text-primary mt-1 flex items-center gap-1">
                        <Sparkles className="h-3 w-3" />
                        Tip: {step.tip}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Troubleshooting */}
          <div>
            <h4 className="font-medium text-sm mb-2">Troubleshooting</h4>
            <ul className="space-y-1">
              {guide.troubleshootingTips.map((tip, index) => (
                <li key={index} className="text-sm text-muted-foreground flex items-start gap-2">
                  <div className="w-1.5 h-1.5 bg-muted-foreground rounded-full mt-1.5" />
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Premium upsell component
 */
function PremiumUpsell({ features, reason, onUpgrade }: PremiumUpsellProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-primary/10 rounded-full">
            <Crown className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <h4 className="font-medium text-sm">Upgrade to Premium</h4>
            <p className="text-xs text-muted-foreground mt-1">{reason}</p>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
              className="mt-2 h-7 px-2 text-xs"
            >
              See premium features
              {isExpanded ? (
                <ChevronDown className="h-3 w-3 ml-1" />
              ) : (
                <ChevronRight className="h-3 w-3 ml-1" />
              )}
            </Button>

            {isExpanded && (
              <ul className="mt-2 space-y-2">
                {features.slice(0, 3).map((feature) => (
                  <li key={feature.feature} className="text-xs">
                    <span className="font-medium">{feature.feature}:</span>{' '}
                    <span className="text-muted-foreground">{feature.premiumBenefit}</span>
                  </li>
                ))}
              </ul>
            )}

            <Button onClick={onUpgrade} size="sm" className="mt-3 min-h-[36px]">
              Upgrade Now
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Use case icon component to avoid creating components during render
 */
function UseCaseIcon({ useCase }: { useCase: TrackerUseCase }) {
  switch (useCase) {
    case 'moving':
      return <Truck className="h-5 w-5 text-primary" />;
    case 'storage':
      return <Warehouse className="h-5 w-5 text-primary" />;
    case 'travel':
      return <Package className="h-5 w-5 text-primary" />;
    default:
      return <Bluetooth className="h-5 w-5 text-primary" />;
  }
}

/**
 * Use case explanation component
 */
function UseCaseExplanation({
  useCase,
  explanation,
}: {
  useCase: TrackerUseCase;
  explanation: { title: string; description: string; benefits: string[]; tips: string[] };
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <UseCaseIcon useCase={useCase} />
          {explanation.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <p className="text-sm text-muted-foreground">{explanation.description}</p>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsExpanded(!isExpanded)}
          className="mt-2 h-7 px-2 text-xs"
        >
          {isExpanded ? 'Hide details' : 'Learn more'}
          {isExpanded ? (
            <ChevronDown className="h-3 w-3 ml-1" />
          ) : (
            <ChevronRight className="h-3 w-3 ml-1" />
          )}
        </Button>

        {isExpanded && (
          <div className="mt-3 space-y-3">
            <div>
              <h5 className="text-xs font-medium mb-1">Benefits</h5>
              <ul className="space-y-1">
                {explanation.benefits.map((benefit, index) => (
                  <li key={index} className="text-xs text-muted-foreground flex items-start gap-2">
                    <div className="w-1 h-1 bg-primary rounded-full mt-1.5" />
                    {benefit}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h5 className="text-xs font-medium mb-1">Tips</h5>
              <ul className="space-y-1">
                {explanation.tips.map((tip, index) => (
                  <li key={index} className="text-xs text-muted-foreground flex items-start gap-2">
                    <Sparkles className="h-3 w-3 text-primary flex-shrink-0 mt-0.5" />
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================
// Main Component
// ============================================

/**
 * Tracker Marketplace Component
 *
 * Displays tracker product recommendations with affiliate links,
 * pairing guides, and premium upsell.
 */
export function TrackerMarketplace({
  useCase,
  containerContext,
  platform = 'unknown',
  userTier = 'free',
  trackerCount = 0,
  onProductClick,
  onUpgradeClick,
  compact = false,
}: TrackerMarketplaceProps) {
  const [recommendations, setRecommendations] = useState<TrackerRecommendation[]>([]);
  const [useCaseExplanation, setUseCaseExplanation] = useState<{
    title: string;
    description: string;
    benefits: string[];
    tips: string[];
  } | null>(null);
  const [premiumFeatures, setPremiumFeatures] = useState<PremiumTrackerFeature[]>([]);
  const [premiumUpsell, setPremiumUpsell] = useState<{ show: boolean; reason: string }>({
    show: false,
    reason: '',
  });
  const [selectedGuide, setSelectedGuide] = useState<PairingGuide | null>(null);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch recommendations
  useEffect(() => {
    async function fetchData() {
      setIsLoading(true);
      setError(null);

      try {
        // Build query params
        const params = new URLSearchParams();
        if (useCase) params.set('useCase', useCase);
        if (containerContext?.type) params.set('containerType', containerContext.type);
        if (containerContext?.isForMoving) params.set('isForMoving', 'true');
        if (containerContext?.isForStorage) params.set('isForStorage', 'true');
        if (containerContext?.hasValuables) params.set('hasValuables', 'true');
        if (platform) params.set('platform', platform);
        params.set('limit', compact ? '2' : '4');

        const response = await fetch(`/api/trackers/marketplace/recommendations?${params}`);
        if (!response.ok) throw new Error('Failed to fetch recommendations');

        const { data } = await response.json();
        setRecommendations(data.recommendations || []);
        if (data.useCase) {
          setUseCaseExplanation(data.useCase);
        }

        // Check premium upsell
        if (userTier !== 'premium') {
          // Simple upsell logic - show if user has trackers or is on free tier
          if (trackerCount >= 3 && userTier === 'free') {
            setPremiumUpsell({
              show: true,
              reason: "You've reached the free tier limit of 3 trackers. Upgrade to add unlimited trackers.",
            });
          } else if (trackerCount >= 1) {
            setPremiumUpsell({
              show: true,
              reason: 'Get proximity alerts, location history, and family sharing with Premium.',
            });
          }

          // Fetch premium features for upsell
          setPremiumFeatures([
            {
              feature: 'Unlimited Trackers',
              description: 'Link as many trackers as you want.',
              freeLimit: '3 trackers',
              premiumBenefit: 'Unlimited tracker links',
            },
            {
              feature: 'Proximity Alerts',
              description: 'Get notified when you leave items behind.',
              freeLimit: 'Not available',
              premiumBenefit: 'Automatic separation alerts',
            },
            {
              feature: 'Location History',
              description: 'See where tracked items have been.',
              freeLimit: '7 days',
              premiumBenefit: 'Unlimited location history',
            },
          ]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An error occurred');
      } finally {
        setIsLoading(false);
      }
    }

    fetchData();
  }, [useCase, containerContext, platform, compact, userTier, trackerCount]);

  // Handle product click
  const handleProductClick = useCallback(
    async (productId: string) => {
      try {
        const response = await fetch('/api/trackers/marketplace', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId,
            placement: compact ? 'container_detail_card' : 'marketplace_page',
          }),
        });

        if (response.ok) {
          const { data } = await response.json();
          if (data.affiliateUrl) {
            onProductClick?.(productId, data.affiliateUrl);
            window.open(data.affiliateUrl, '_blank', 'noopener,noreferrer');
          }
        }
      } catch {
        // Fallback: open product page directly
        const product = recommendations.find((r) => r.tracker.id === productId);
        if (product) {
          window.open(product.tracker.affiliateUrl, '_blank', 'noopener,noreferrer');
        }
      }
    },
    [compact, onProductClick, recommendations]
  );

  // Handle guide click
  const handleGuideClick = useCallback(async (trackerType: string) => {
    try {
      const response = await fetch(`/api/trackers/marketplace/guides?type=${trackerType}`);
      if (response.ok) {
        const { data } = await response.json();
        setSelectedGuide(data);
        setIsGuideOpen(true);
      }
    } catch {
      // Ignore errors for guide fetch
    }
  }, []);

  // Handle upgrade click
  const handleUpgradeClick = useCallback(() => {
    onUpgradeClick?.();
  }, [onUpgradeClick]);

  // Compact card view
  if (compact) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Bluetooth className="h-4 w-4 text-primary" />
            Add a Tracker
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : error ? (
            <p className="text-sm text-muted-foreground">{error}</p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground mb-3">
                Track this container&apos;s location with a Bluetooth tracker.
              </p>
              <div className="space-y-3">
                {recommendations.slice(0, 2).map((rec) => (
                  <TrackerProductCard
                    key={rec.tracker.id}
                    product={rec.tracker}
                    reason={rec.reason}
                    onBuyClick={handleProductClick}
                    onGuideClick={handleGuideClick}
                  />
                ))}
              </div>
              {premiumUpsell.show && (
                <div className="mt-3">
                  <PremiumUpsell
                    features={premiumFeatures}
                    reason={premiumUpsell.reason}
                    onUpgrade={handleUpgradeClick}
                  />
                </div>
              )}
            </>
          )}
        </CardContent>

        <PairingGuideDialog
          guide={selectedGuide}
          isOpen={isGuideOpen}
          onClose={() => setIsGuideOpen(false)}
        />
      </Card>
    );
  }

  // Full marketplace view
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <Bluetooth className="h-6 w-6 text-primary" />
          Bluetooth Trackers
        </h2>
        <p className="text-muted-foreground mt-1">
          Track your containers and items with Bluetooth trackers from Apple, Tile, and more.
        </p>
      </div>

      {/* Use case explanation */}
      {useCase && useCaseExplanation && (
        <UseCaseExplanation useCase={useCase} explanation={useCaseExplanation} />
      )}

      {/* Product recommendations */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : error ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-muted-foreground">{error}</p>
            <Button
              variant="outline"
              onClick={() => window.location.reload()}
              className="mt-4 min-h-[44px]"
            >
              Try Again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {recommendations.map((rec) => (
            <TrackerProductCard
              key={rec.tracker.id}
              product={rec.tracker}
              reason={rec.reason}
              useCaseBenefit={rec.useCaseBenefit}
              onBuyClick={handleProductClick}
              onGuideClick={handleGuideClick}
            />
          ))}
        </div>
      )}

      {/* Premium upsell */}
      {premiumUpsell.show && (
        <PremiumUpsell
          features={premiumFeatures}
          reason={premiumUpsell.reason}
          onUpgrade={handleUpgradeClick}
        />
      )}

      {/* Pairing guide dialog */}
      <PairingGuideDialog
        guide={selectedGuide}
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />
    </div>
  );
}

export default TrackerMarketplace;

'use client';

import React from 'react';
import Image from 'next/image';
import { ExternalLink, Star, ShoppingCart, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

/**
 * Amazon product information for display
 */
export interface AmazonProductDisplayInfo {
  asin: string;
  title: string;
  brand?: string;
  imageUrl?: string;
  affiliateUrl: string;
  currentPrice?: number;
  listPrice?: number;
  currency?: string;
  isPrime?: boolean;
  rating?: number;
  reviewCount?: number;
  availability?: string;
}

interface AmazonProductCardProps {
  product: AmazonProductDisplayInfo;
  lastPurchasePrice?: number;
  onBuyAgain?: () => void;
  onLink?: () => void;
  showLinkButton?: boolean;
  compact?: boolean;
}

/**
 * AmazonProductCard
 *
 * Displays Amazon product information with pricing, ratings, and buy links.
 * Supports both compact (inline) and full card views.
 */
export const AmazonProductCard = React.memo(function AmazonProductCard({
  product,
  lastPurchasePrice,
  onBuyAgain,
  onLink,
  showLinkButton = false,
  compact = false,
}: AmazonProductCardProps) {
  const currency = product.currency || 'USD';
  const currencySymbol = currency === 'USD' ? '$' : currency;

  // Calculate price difference from last purchase
  const priceDiff =
    lastPurchasePrice && product.currentPrice
      ? product.currentPrice - lastPurchasePrice
      : undefined;

  // Calculate savings from list price
  const savingsPercent =
    product.listPrice && product.currentPrice
      ? Math.round(((product.listPrice - product.currentPrice) / product.listPrice) * 100)
      : undefined;

  if (compact) {
    return (
      <div className="flex items-center gap-3 p-3 rounded-lg border bg-card">
        {product.imageUrl && (
          <div className="relative h-12 w-12 flex-shrink-0">
            <Image
              src={product.imageUrl}
              alt={product.title}
              fill
              sizes="48px"
              className="object-contain rounded"
            />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{product.title}</p>
          {product.currentPrice && (
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-primary">
                {currencySymbol}
                {product.currentPrice.toFixed(2)}
              </span>
              {product.isPrime && (
                <Badge variant="secondary" className="text-xs px-1 py-0">
                  Prime
                </Badge>
              )}
            </div>
          )}
        </div>
        <Button
          size="sm"
          variant="outline"
          asChild
          className="flex-shrink-0"
        >
          <a
            href={product.affiliateUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View ${product.title} on Amazon`}
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        </Button>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start gap-4">
          {product.imageUrl && (
            <div className="relative h-20 w-20 flex-shrink-0">
              <Image
                src={product.imageUrl}
                alt={product.title}
                fill
                sizes="80px"
                className="object-contain rounded"
              />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <CardTitle className="text-base line-clamp-2">{product.title}</CardTitle>
            {product.brand && (
              <p className="text-sm text-muted-foreground mt-1">{product.brand}</p>
            )}
            {product.rating && (
              <div className="flex items-center gap-1 mt-1">
                <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                <span className="text-sm">{product.rating.toFixed(1)}</span>
                {product.reviewCount && (
                  <span className="text-sm text-muted-foreground">
                    ({product.reviewCount.toLocaleString()})
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* Pricing section */}
        <div className="space-y-2">
          {product.currentPrice && (
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold text-primary">
                {currencySymbol}
                {product.currentPrice.toFixed(2)}
              </span>
              {product.listPrice && product.listPrice > product.currentPrice && (
                <>
                  <span className="text-sm text-muted-foreground line-through">
                    {currencySymbol}
                    {product.listPrice.toFixed(2)}
                  </span>
                  {savingsPercent && (
                    <Badge variant="secondary" className="bg-green-100 text-green-800">
                      {savingsPercent}% off
                    </Badge>
                  )}
                </>
              )}
            </div>
          )}

          {/* Price comparison to last purchase */}
          {priceDiff !== undefined && (
            <div className="flex items-center gap-2 text-sm">
              {priceDiff > 0 ? (
                <>
                  <TrendingUp className="h-4 w-4 text-red-500" />
                  <span className="text-red-600">
                    {currencySymbol}
                    {priceDiff.toFixed(2)} more than your purchase
                  </span>
                </>
              ) : priceDiff < 0 ? (
                <>
                  <TrendingDown className="h-4 w-4 text-green-500" />
                  <span className="text-green-600">
                    {currencySymbol}
                    {Math.abs(priceDiff).toFixed(2)} less than your purchase
                  </span>
                </>
              ) : (
                <>
                  <Minus className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">Same as your purchase price</span>
                </>
              )}
            </div>
          )}

          {/* Prime and availability */}
          <div className="flex items-center gap-2">
            {product.isPrime && (
              <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                Prime
              </Badge>
            )}
            {product.availability && (
              <span className="text-sm text-muted-foreground">{product.availability}</span>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex gap-2 mt-4">
          {onBuyAgain ? (
            <Button onClick={onBuyAgain} className="flex-1" asChild>
              <a
                href={product.affiliateUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ShoppingCart className="h-4 w-4 mr-2" />
                Buy Again
              </a>
            </Button>
          ) : (
            <Button className="flex-1" asChild>
              <a
                href={product.affiliateUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                View on Amazon
              </a>
            </Button>
          )}
          {showLinkButton && onLink && (
            <Button variant="outline" onClick={onLink}>
              Link
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
});

AmazonProductCard.displayName = 'AmazonProductCard';

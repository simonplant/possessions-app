'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ExternalLink, ShoppingCart, Link2, RefreshCw, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { AmazonProductCard, AmazonProductDisplayInfo } from '@/components/AmazonProductCard';
import { toast } from 'sonner';

interface AmazonProductSectionProps {
  itemId: string;
  itemName: string;
  purchasePrice?: string | null;
  category?: string | null;
  amazonAsin?: string;
}

interface AmazonMatchData {
  success: boolean;
  match?: {
    asin: string;
    title: string;
    brand?: string;
    imageUrl?: string;
    detailPageUrl: string;
    currentPrice?: number;
    listPrice?: number;
    currency: string;
    isPrime: boolean;
    rating?: number;
    reviewCount?: number;
    availability?: string;
  };
  confidence: number;
  matchType: 'upc' | 'name' | 'ai_suggestion' | 'none';
  alternatives?: Array<{
    asin: string;
    title: string;
    brand?: string;
    imageUrl?: string;
    detailPageUrl: string;
    currentPrice?: number;
    currency: string;
    isPrime: boolean;
  }>;
  error?: string;
}

/**
 * AmazonProductSection
 *
 * Displays Amazon product matching and buy-again functionality on item detail page.
 * Handles automatic matching, manual linking, and affiliate link generation.
 */
export function AmazonProductSection({
  itemId,
  itemName,
  purchasePrice,
  category,
  amazonAsin,
}: AmazonProductSectionProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [matchData, setMatchData] = useState<AmazonMatchData | null>(null);
  const [linkedAsin, setLinkedAsin] = useState<string | undefined>(amazonAsin);
  const [showAlternatives, setShowAlternatives] = useState(false);

  const fetchMatch = useCallback(async () => {
    setIsLoading(true);

    try {
      // If we have a linked ASIN, fetch that directly
      if (linkedAsin) {
        const response = await fetch(`/api/amazon/lookup?asin=${linkedAsin}`);
        const data = await response.json();

        if (data.success && data.product) {
          setMatchData({
            success: true,
            match: data.product,
            confidence: 1.0,
            matchType: 'upc', // Linked is treated as exact match
          });
        } else {
          setMatchData({
            success: false,
            confidence: 0,
            matchType: 'none',
            error: 'Linked product not found',
          });
        }
      } else {
        // Try to match by item name
        const response = await fetch('/api/amazon/match', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemName,
            category,
          }),
        });
        const data = await response.json();
        setMatchData(data);
      }
    } catch {
      setMatchData({
        success: false,
        confidence: 0,
        matchType: 'none',
        error: 'Failed to fetch Amazon product',
      });
    } finally {
      setIsLoading(false);
    }
  }, [itemName, category, linkedAsin]);

  useEffect(() => {
    fetchMatch();
  }, [fetchMatch]);

  const handleLinkProduct = async (asin: string) => {
    try {
      const response = await fetch('/api/amazon/buy-again', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, asin }),
      });

      const data = await response.json();

      if (data.success) {
        setLinkedAsin(asin);
        toast.success('Product linked successfully');
        fetchMatch();
      } else {
        toast.error(data.error || 'Failed to link product');
      }
    } catch {
      toast.error('Failed to link product');
    }
  };

  const handleBuyClick = (_asin: string) => {
    // Track the click
    fetch('/api/integrations/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partnerId: 'amazon',
        sourceType: 'item_detail',
        sourceId: itemId,
        placement: 'amazon_product_section',
      }),
    }).catch(() => {
      // Silently fail analytics
    });
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <ShoppingCart className="h-5 w-5" />
            Amazon Product
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </CardContent>
      </Card>
    );
  }

  // No match found
  if (!matchData?.success || !matchData.match) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <ShoppingCart className="h-5 w-5" />
            Amazon Product
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <AlertCircle className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
            <p className="text-muted-foreground mb-4">
              {matchData?.error || 'No matching Amazon product found'}
            </p>
            <div className="flex justify-center gap-2">
              <Button variant="outline" asChild>
                <a
                  href={`https://www.amazon.com/s?k=${encodeURIComponent(itemName)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Search Amazon
                </a>
              </Button>
              <Button variant="ghost" onClick={fetchMatch}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Retry
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  const product = matchData.match;
  const productDisplay: AmazonProductDisplayInfo = {
    asin: product.asin,
    title: product.title,
    brand: product.brand,
    imageUrl: product.imageUrl,
    affiliateUrl: product.detailPageUrl,
    currentPrice: product.currentPrice,
    listPrice: product.listPrice,
    currency: product.currency,
    isPrime: product.isPrime,
    rating: product.rating,
    reviewCount: product.reviewCount,
    availability: product.availability,
  };

  const lastPurchasePrice = purchasePrice ? parseFloat(purchasePrice) : undefined;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <ShoppingCart className="h-5 w-5" />
            Amazon Product
          </CardTitle>
          <div className="flex items-center gap-2">
            {linkedAsin && (
              <Badge variant="secondary" className="bg-green-100 text-green-800">
                Linked
              </Badge>
            )}
            {!linkedAsin && matchData.confidence < 0.8 && (
              <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">
                {Math.round(matchData.confidence * 100)}% match
              </Badge>
            )}
            <Button variant="ghost" size="sm" onClick={fetchMatch}>
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <AmazonProductCard
          product={productDisplay}
          lastPurchasePrice={lastPurchasePrice}
          onBuyAgain={() => handleBuyClick(product.asin)}
          showLinkButton={!linkedAsin}
          onLink={() => handleLinkProduct(product.asin)}
        />

        {/* Show alternatives if confidence is low and not linked */}
        {!linkedAsin &&
          matchData.alternatives &&
          matchData.alternatives.length > 0 &&
          matchData.confidence < 0.9 && (
            <div className="border-t pt-4">
              <button
                onClick={() => setShowAlternatives(!showAlternatives)}
                className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1"
              >
                {showAlternatives ? 'Hide' : 'Show'} {matchData.alternatives.length} alternative
                {matchData.alternatives.length > 1 ? 's' : ''}
              </button>

              {showAlternatives && (
                <div className="mt-3 space-y-2">
                  {matchData.alternatives.map((alt) => (
                    <div
                      key={alt.asin}
                      className="flex items-center gap-3 p-2 rounded-lg border hover:bg-muted/50"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{alt.title}</p>
                        {alt.currentPrice && (
                          <p className="text-sm text-muted-foreground">
                            ${alt.currentPrice.toFixed(2)}
                            {alt.isPrime && ' • Prime'}
                          </p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleLinkProduct(alt.asin)}
                      >
                        <Link2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
      </CardContent>
    </Card>
  );
}

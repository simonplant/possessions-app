'use client';

import React, { useState, useCallback } from 'react';
import { ShoppingCart, ExternalLink, Loader2, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { AmazonProductCard, AmazonProductDisplayInfo } from './AmazonProductCard';
import { toast } from 'sonner';

interface BuyAgainButtonProps {
  itemId: string;
  itemName: string;
}

interface BuyAgainData {
  itemId: string;
  itemName: string;
  asin?: string;
  affiliateUrl: string;
  currentPrice?: number;
  lastPurchasePrice?: number;
  priceDifference?: number;
}

/**
 * BuyAgainButton
 *
 * Button that fetches Amazon product info and displays buy again options.
 * Shows price comparison if original purchase price is known.
 */
export function BuyAgainButton({ itemId, itemName }: BuyAgainButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [buyAgainData, setBuyAgainData] = useState<BuyAgainData | null>(null);
  const [productInfo, setProductInfo] = useState<AmazonProductDisplayInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchBuyAgainData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/amazon/buy-again?itemId=${itemId}`);
      const data = await response.json();

      if (!data.success) {
        setError(data.error || 'Could not find Amazon product');
        return;
      }

      setBuyAgainData(data.data);

      // If we have an ASIN, fetch full product details
      if (data.data?.asin) {
        const productResponse = await fetch(`/api/amazon/lookup?asin=${data.data.asin}`);
        const productData = await productResponse.json();

        if (productData.success && productData.product) {
          setProductInfo({
            asin: productData.product.asin,
            title: productData.product.title,
            brand: productData.product.brand,
            imageUrl: productData.product.imageUrl,
            affiliateUrl: data.data.affiliateUrl,
            currentPrice: productData.product.currentPrice,
            listPrice: productData.product.listPrice,
            currency: productData.product.currency,
            isPrime: productData.product.isPrime,
            rating: productData.product.rating,
            reviewCount: productData.product.reviewCount,
            availability: productData.product.availability,
          });
        }
      }
    } catch {
      setError('Failed to fetch product information');
    } finally {
      setIsLoading(false);
    }
  }, [itemId]);

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open && !buyAgainData) {
      fetchBuyAgainData();
    }
  };

  const handleBuyAgainClick = () => {
    // Track the click for analytics
    if (buyAgainData?.asin) {
      fetch('/api/integrations/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: 'amazon',
          sourceType: 'buy_again',
          sourceId: itemId,
          placement: 'item_detail',
        }),
      }).catch(() => {
        // Silently fail analytics
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <ShoppingCart className="h-4 w-4 mr-2" />
          Buy Again
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Buy Again</DialogTitle>
          <DialogDescription>
            Find &quot;{itemName}&quot; on Amazon for repurchase
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {isLoading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          )}

          {error && !isLoading && (
            <div className="text-center py-4">
              <p className="text-muted-foreground mb-4">{error}</p>
              <Button variant="outline" asChild>
                <a
                  href={`https://www.amazon.com/s?k=${encodeURIComponent(itemName)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Search on Amazon
                </a>
              </Button>
            </div>
          )}

          {productInfo && !isLoading && (
            <AmazonProductCard
              product={productInfo}
              lastPurchasePrice={buyAgainData?.lastPurchasePrice}
              onBuyAgain={handleBuyAgainClick}
            />
          )}

          {buyAgainData && !productInfo && !isLoading && !error && (
            <div className="text-center py-4">
              <p className="text-muted-foreground mb-4">Product details not available</p>
              <Button asChild>
                <a
                  href={buyAgainData.affiliateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleBuyAgainClick}
                >
                  <ShoppingCart className="h-4 w-4 mr-2" />
                  View on Amazon
                </a>
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * LinkToAmazonButton
 *
 * Button to manually link an item to an Amazon product via ASIN.
 */
interface LinkToAmazonButtonProps {
  itemId: string;
  itemName: string;
  onLinked?: () => void;
}

export function LinkToAmazonButton({ itemId, itemName, onLinked }: LinkToAmazonButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [asin, setAsin] = useState('');
  const [isLinking, setIsLinking] = useState(false);

  const handleLink = async () => {
    if (!asin || asin.length !== 10) {
      toast.error('Please enter a valid 10-character ASIN');
      return;
    }

    setIsLinking(true);

    try {
      const response = await fetch('/api/amazon/buy-again', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, asin: asin.toUpperCase() }),
      });

      const data = await response.json();

      if (data.success) {
        toast.success('Item linked to Amazon product');
        setIsOpen(false);
        setAsin('');
        onLinked?.();
      } else {
        toast.error(data.error || 'Failed to link product');
      }
    } catch {
      toast.error('Failed to link product');
    } finally {
      setIsLinking(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Link2 className="h-4 w-4 mr-2" />
          Link to Amazon
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Link to Amazon Product</DialogTitle>
          <DialogDescription>
            Enter the Amazon ASIN to link &quot;{itemName}&quot; for easy repurchasing
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div>
            <label htmlFor="asin" className="text-sm font-medium">
              Amazon ASIN
            </label>
            <input
              id="asin"
              type="text"
              value={asin}
              onChange={(e) => setAsin(e.target.value.toUpperCase())}
              placeholder="B0XXXXXXXXX"
              maxLength={10}
              className="mt-1 w-full px-3 py-2 border rounded-md"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Find the ASIN in the product URL or details section on Amazon
            </p>
          </div>

          <div className="flex gap-2">
            <Button onClick={handleLink} disabled={isLinking || asin.length !== 10}>
              {isLinking ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Link2 className="h-4 w-4 mr-2" />
              )}
              Link Product
            </Button>
            <Button variant="outline" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

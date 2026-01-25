'use client';

import { logError } from '@/lib/error-logger';
import { useState, useEffect, useCallback } from 'react';
import {
  Printer,
  ExternalLink,
  AlertCircle,
  Star,
  Bluetooth,
  Wifi,
  Usb,
  Package,
  BookOpen,
  HelpCircle,
  Filter,
  ChevronDown,
  Home,
  Building,
  Warehouse,
  Smartphone,
  ShoppingCart,
} from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Printer Marketplace Page
 * HW-INT-001: Label printer marketplace - Brother, DYMO, Rollo affiliate
 *
 * Features:
 * - Recommended printers shown based on use case
 * - Affiliate links included for Brother, DYMO, Rollo
 * - Label supply links provided for consumables
 * - Setup guides created for each supported printer
 * - Purchase conversion tracked for analytics
 * - Troubleshooting resources linked from printer settings
 */

interface PrinterProduct {
  id: string;
  brand: 'Brother' | 'DYMO' | 'Rollo';
  model: string;
  name: string;
  description: string;
  imageUrl: string;
  printerType: string;
  connectionTypes: Array<'bluetooth' | 'usb' | 'wifi'>;
  labelWidthMm: number;
  labelHeightMm: number;
  features: string[];
  priceUsd: number;
  affiliateUrl: string;
  setupGuideUrl: string;
  troubleshootingUrl: string;
  useCases: Array<'home' | 'office' | 'warehouse' | 'mobile'>;
  rating: number;
  reviewCount: number;
  inStock: boolean;
}

interface PrinterRecommendation {
  printer: PrinterProduct;
  reason: string;
  matchScore: number;
}

interface LabelSupply {
  id: string;
  brand: string;
  name: string;
  description: string;
  compatiblePrinters: string[];
  labelWidthMm: number;
  labelHeightMm: number;
  labelsPerRoll: number;
  priceUsd: number;
  affiliateUrl: string;
  isGeneric: boolean;
}

interface TroubleshootingResource {
  brand: string;
  url: string;
  description: string;
}

type UseCase = 'home' | 'office' | 'warehouse' | 'mobile' | 'all';
type Brand = 'Brother' | 'DYMO' | 'Rollo' | 'all';

const useCaseIcons: Record<UseCase, React.ElementType> = {
  home: Home,
  office: Building,
  warehouse: Warehouse,
  mobile: Smartphone,
  all: Filter,
};

const useCaseLabels: Record<UseCase, string> = {
  home: 'Home Inventory',
  office: 'Office Use',
  warehouse: 'Warehouse',
  mobile: 'Mobile Labeling',
  all: 'All Use Cases',
};

const brandColors: Record<string, string> = {
  Brother: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  DYMO: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  Rollo: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
};

export default function PrinterMarketplacePage() {
  const [recommendations, setRecommendations] = useState<PrinterRecommendation[]>([]);
  const [allProducts, setAllProducts] = useState<PrinterProduct[]>([]);
  const [supplies, setSupplies] = useState<LabelSupply[]>([]);
  const [troubleshootingResources, setTroubleshootingResources] = useState<
    TroubleshootingResource[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [selectedUseCase, setSelectedUseCase] = useState<UseCase>('all');
  const [selectedBrand, setSelectedBrand] = useState<Brand>('all');
  const [showFilters, setShowFilters] = useState(false);

  // Selected printer for supplies
  const [selectedPrinterId, setSelectedPrinterId] = useState<string | null>(null);

  // Fetch data
  useEffect(() => {
    async function fetchData() {
      try {
        setIsLoading(true);
        setError(null);

        // Fetch in parallel
        const [recsResponse, productsResponse, suppliesResponse, troubleshootingResponse] =
          await Promise.all([
            fetch(`/api/printer-marketplace/recommendations?useCase=${selectedUseCase}`),
            fetch(
              `/api/printer-marketplace?${selectedBrand !== 'all' ? `brand=${selectedBrand}` : ''}&${selectedUseCase !== 'all' ? `useCase=${selectedUseCase}` : ''}`
            ),
            fetch(
              `/api/printer-marketplace/supplies${selectedPrinterId ? `?printerId=${selectedPrinterId}` : ''}`
            ),
            fetch('/api/printer-marketplace/troubleshooting'),
          ]);

        if (!recsResponse.ok || !productsResponse.ok) {
          throw new Error('Failed to load printer data');
        }

        const [recsData, productsData, suppliesData, troubleshootingData] = await Promise.all([
          recsResponse.json(),
          productsResponse.json(),
          suppliesResponse.json(),
          troubleshootingResponse.json(),
        ]);

        setRecommendations(recsData.data || []);
        setAllProducts(productsData.data || []);
        setSupplies(suppliesData.data || []);
        setTroubleshootingResources(troubleshootingData.data || []);
      } catch (err) {
        logError(err, { route: '/hardware/printers', userAction: 'loadPrinters' });
        setError(err instanceof Error ? err.message : 'Failed to load printer marketplace');
      } finally {
        setIsLoading(false);
      }
    }

    fetchData();
  }, [selectedUseCase, selectedBrand, selectedPrinterId]);

  // Track affiliate click
  const handleBuyClick = useCallback(
    async (product: PrinterProduct, placement: string) => {
      try {
        // Track the click
        const response = await fetch('/api/printer-marketplace/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId: product.id,
            placement,
            deviceType:
              typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'desktop',
          }),
        });

        if (response.ok) {
          const data = await response.json();
          // Open affiliate link in new tab
          window.open(data.data.url, '_blank', 'noopener,noreferrer');
        } else {
          // Fallback: open direct link
          window.open(product.affiliateUrl, '_blank', 'noopener,noreferrer');
        }
      } catch {
        // Fallback: open direct link on error
        window.open(product.affiliateUrl, '_blank', 'noopener,noreferrer');
      }
    },
    []
  );

  // Render connection icons
  const renderConnectionIcons = (types: Array<'bluetooth' | 'usb' | 'wifi'>) => {
    return (
      <div className="flex gap-1">
        {types.includes('bluetooth') && (
          <Bluetooth className="h-4 w-4 text-blue-500" aria-label="Bluetooth" />
        )}
        {types.includes('wifi') && (
          <Wifi className="h-4 w-4 text-green-500" aria-label="WiFi" />
        )}
        {types.includes('usb') && <Usb className="h-4 w-4 text-gray-500" aria-label="USB" />}
      </div>
    );
  };

  // Render star rating
  const renderRating = (rating: number, reviewCount: number) => {
    return (
      <div className="flex items-center gap-1">
        <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
        <span className="text-sm font-medium">{rating.toFixed(1)}</span>
        <span className="text-xs text-muted-foreground">({reviewCount.toLocaleString()})</span>
      </div>
    );
  };

  // Render printer card
  const renderPrinterCard = (
    product: PrinterProduct,
    recommendation?: PrinterRecommendation,
    placement = 'product_card'
  ) => {
    return (
      <Card
        key={product.id}
        className="flex flex-col h-full"
        role="article"
        aria-label={product.name}
      >
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <Badge className={brandColors[product.brand]}>{product.brand}</Badge>
            {recommendation && recommendation.matchScore >= 70 && (
              <Badge variant="default" className="shrink-0">
                Recommended
              </Badge>
            )}
          </div>
          <CardTitle className="text-lg mt-2">{product.model}</CardTitle>
          <CardDescription>{product.name}</CardDescription>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col gap-4">
          {/* Connection types */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Connectivity</span>
            {renderConnectionIcons(product.connectionTypes)}
          </div>

          {/* Rating */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Rating</span>
            {renderRating(product.rating, product.reviewCount)}
          </div>

          {/* Price */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Price</span>
            <span className="text-lg font-bold">${product.priceUsd.toFixed(2)}</span>
          </div>

          {/* Use cases */}
          <div className="flex flex-wrap gap-1">
            {product.useCases.map((uc) => {
              const Icon = useCaseIcons[uc];
              return (
                <Badge key={uc} variant="outline" className="text-xs">
                  <Icon className="h-3 w-3 mr-1" />
                  {useCaseLabels[uc]}
                </Badge>
              );
            })}
          </div>

          {/* Features (first 3) */}
          <ul className="text-sm text-muted-foreground space-y-1">
            {product.features.slice(0, 3).map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <span className="text-primary">•</span>
                {feature}
              </li>
            ))}
          </ul>

          {/* Recommendation reason */}
          {recommendation && (
            <p className="text-sm text-primary bg-primary/10 p-2 rounded">
              {recommendation.reason}
            </p>
          )}

          {/* Actions */}
          <div className="mt-auto pt-4 flex flex-col gap-2">
            <Button
              className="w-full min-h-[44px]"
              onClick={() => handleBuyClick(product, placement)}
              aria-label={`Buy ${product.name} - ${product.priceUsd.toFixed(2)} dollars`}
            >
              <ShoppingCart className="h-4 w-4 mr-2" />
              Buy Now
              <ExternalLink className="h-3 w-3 ml-2" />
            </Button>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1 min-h-[44px]"
                onClick={() => window.open(product.setupGuideUrl, '_blank', 'noopener,noreferrer')}
                aria-label={`Setup guide for ${product.model}`}
              >
                <BookOpen className="h-4 w-4 mr-1" />
                Setup
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="flex-1 min-h-[44px]"
                onClick={() => {
                  setSelectedPrinterId(product.id);
                  // Scroll to supplies section
                  document.getElementById('supplies-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                aria-label={`View supplies for ${product.model}`}
              >
                <Package className="h-4 w-4 mr-1" />
                Supplies
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Printer className="h-8 w-8 text-muted-foreground" />
          <h1 className="page-title">Label Printer Marketplace</h1>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-20" />
                <Skeleton className="h-5 w-32 mt-2" />
                <Skeleton className="h-4 w-48 mt-1" />
              </CardHeader>
              <CardContent className="space-y-4">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-10 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center gap-3">
        <Printer className="h-8 w-8 text-muted-foreground" />
        <div>
          <h1 className="page-title">Label Printer Marketplace</h1>
          <p className="text-muted-foreground">
            Find the perfect label printer for your inventory management needs
          </p>
        </div>
      </div>

      {/* Back to Settings */}
      <div>
        <Button variant="ghost" asChild className="min-h-[44px]">
          <Link href="/settings">Back to Settings</Link>
        </Button>
      </div>

      {/* Error State */}
      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-destructive">Error loading marketplace</p>
                <p className="text-sm text-muted-foreground mt-1">{error}</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 min-h-[44px]"
                  onClick={() => window.location.reload()}
                >
                  Try Again
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <button
            type="button"
            className="flex items-center justify-between w-full"
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
            aria-controls="filter-content"
          >
            <div className="flex items-center gap-2">
              <Filter className="h-5 w-5 text-primary" />
              <CardTitle className="text-base">Filter Printers</CardTitle>
            </div>
            <ChevronDown
              className={`h-5 w-5 transition-transform ${showFilters ? 'rotate-180' : ''}`}
            />
          </button>
        </CardHeader>
        {showFilters && (
          <CardContent id="filter-content" className="pt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="use-case-filter" className="text-sm font-medium">
                  Use Case
                </label>
                <Select
                  value={selectedUseCase}
                  onValueChange={(v) => setSelectedUseCase(v as UseCase)}
                >
                  <SelectTrigger id="use-case-filter" className="min-h-[44px]">
                    <SelectValue placeholder="Select use case" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Use Cases</SelectItem>
                    <SelectItem value="home">Home Inventory</SelectItem>
                    <SelectItem value="office">Office Use</SelectItem>
                    <SelectItem value="warehouse">Warehouse</SelectItem>
                    <SelectItem value="mobile">Mobile Labeling</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label htmlFor="brand-filter" className="text-sm font-medium">
                  Brand
                </label>
                <Select
                  value={selectedBrand}
                  onValueChange={(v) => setSelectedBrand(v as Brand)}
                >
                  <SelectTrigger id="brand-filter" className="min-h-[44px]">
                    <SelectValue placeholder="Select brand" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Brands</SelectItem>
                    <SelectItem value="Brother">Brother</SelectItem>
                    <SelectItem value="DYMO">DYMO</SelectItem>
                    <SelectItem value="Rollo">Rollo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Recommendations Section */}
      {recommendations.length > 0 && (
        <section aria-labelledby="recommendations-heading">
          <h2 id="recommendations-heading" className="text-xl font-semibold mb-4">
            Recommended for You
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recommendations.slice(0, 3).map((rec) =>
              renderPrinterCard(rec.printer, rec, 'recommendation')
            )}
          </div>
        </section>
      )}

      {/* All Products Section */}
      <section aria-labelledby="products-heading">
        <h2 id="products-heading" className="text-xl font-semibold mb-4">
          All Printers ({allProducts.length})
        </h2>
        {allProducts.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Printer className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium">No printers match your filters</h3>
              <p className="text-muted-foreground mt-2">
                Try adjusting your filters to see more options.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {allProducts.map((product) => renderPrinterCard(product))}
          </div>
        )}
      </section>

      {/* Label Supplies Section */}
      <section id="supplies-section" aria-labelledby="supplies-heading">
        <h2 id="supplies-heading" className="text-xl font-semibold mb-4">
          Label Supplies
          {selectedPrinterId && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-2"
              onClick={() => setSelectedPrinterId(null)}
            >
              (Clear filter)
            </Button>
          )}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {supplies.map((supply) => (
            <Card key={supply.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <Badge variant={supply.isGeneric ? 'secondary' : 'outline'}>
                    {supply.brand}
                  </Badge>
                </div>
                <CardTitle className="text-base mt-2">{supply.name}</CardTitle>
                <CardDescription>{supply.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Labels per roll</span>
                  <span>{supply.labelsPerRoll > 0 ? supply.labelsPerRoll : 'Continuous'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Price</span>
                  <span className="font-bold">${supply.priceUsd.toFixed(2)}</span>
                </div>
                <Button
                  className="w-full min-h-[44px]"
                  variant="outline"
                  onClick={() =>
                    window.open(supply.affiliateUrl, '_blank', 'noopener,noreferrer')
                  }
                  aria-label={`Buy ${supply.name}`}
                >
                  <ShoppingCart className="h-4 w-4 mr-2" />
                  Buy Supplies
                  <ExternalLink className="h-3 w-3 ml-2" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Troubleshooting Resources */}
      <section aria-labelledby="troubleshooting-heading">
        <h2 id="troubleshooting-heading" className="text-xl font-semibold mb-4">
          Troubleshooting & Support
        </h2>
        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {troubleshootingResources.map((resource) => (
                <a
                  key={resource.brand}
                  href={resource.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-3 p-3 rounded-lg border hover:bg-accent/50 transition-colors min-h-[44px]"
                  aria-label={`${resource.description} (opens in new tab)`}
                >
                  <HelpCircle className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-medium">{resource.brand} Support</p>
                    <p className="text-sm text-muted-foreground">{resource.description}</p>
                  </div>
                  <ExternalLink className="h-4 w-4 text-muted-foreground shrink-0" />
                </a>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Affiliate Disclosure */}
      <Card className="border-dashed">
        <CardContent className="py-6">
          <div className="flex items-start gap-3">
            <ExternalLink className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-sm">Affiliate Disclosure</p>
              <p className="text-sm text-muted-foreground mt-1">
                We may earn a commission when you purchase through links on this page. This helps
                support the development of Possessions at no extra cost to you. We only recommend
                products we believe will help you manage your inventory effectively.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

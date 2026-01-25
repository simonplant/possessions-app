'use client';

import React, { useState } from 'react';
import {
  Search,
  MapPin,
  Star,
  Thermometer,
  Lock,
  Car,
  ExternalLink,
  Package,
  ArrowRight,
  Loader2,
  Check,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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

// Types from the service
interface StorageSizeRecommendation {
  recommendedSize: string;
  containerCount: number;
  itemCount: number;
  squareFeet: number;
  description: string;
  typicalUse: string;
  confidence: 'low' | 'medium' | 'high';
  alternativeSizes: {
    size: string;
    reason: string;
  }[];
}

interface StorageUnitFeatures {
  climateControl?: boolean;
  driveUpAccess?: boolean;
  firstFloor?: boolean;
  security24hr?: boolean;
  videoSurveillance?: boolean;
  alarmSystem?: boolean;
}

interface StorageUnit {
  unitSize: string;
  squareFeet: number;
  description: string;
  floor?: number;
  features: StorageUnitFeatures;
  monthlyPrice: number;
  firstMonthPrice?: number;
  moveInCost: number;
  promotionText?: string;
  isAvailable: boolean;
  reservationUrl: string;
}

interface StorageFacility {
  provider: string;
  facilityId: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  phone: string;
  rating: number;
  reviewCount: number;
  distanceMiles: number;
  units: StorageUnit[];
}

interface StorageSearchResults {
  recommendation: StorageSizeRecommendation;
  facilities: StorageFacility[];
  cheapestQuote: {
    id: string;
    facilityName: string;
    monthlyPrice: string;
    unitSize: string;
  } | null;
  searchParams: {
    zipCode: string;
    radius: number;
    unitSize: string;
  };
  fetchedAt: string;
}

interface StorageFinderClientProps {
  initialRecommendation: StorageSizeRecommendation;
}

const UNIT_SIZES = [
  { value: '5x5', label: "5'×5' (25 sq ft)", sqft: 25 },
  { value: '5x10', label: "5'×10' (50 sq ft)", sqft: 50 },
  { value: '5x15', label: "5'×15' (75 sq ft)", sqft: 75 },
  { value: '10x10', label: "10'×10' (100 sq ft)", sqft: 100 },
  { value: '10x15', label: "10'×15' (150 sq ft)", sqft: 150 },
  { value: '10x20', label: "10'×20' (200 sq ft)", sqft: 200 },
  { value: '10x25', label: "10'×25' (250 sq ft)", sqft: 250 },
  { value: '10x30', label: "10'×30' (300 sq ft)", sqft: 300 },
];

export function StorageFinderClient({ initialRecommendation }: StorageFinderClientProps) {
  const [recommendation] = useState(initialRecommendation);
  const [zipCode, setZipCode] = useState('');
  const [selectedSize, setSelectedSize] = useState(initialRecommendation.recommendedSize);
  const [radius, setRadius] = useState('25');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<StorageSearchResults | null>(null);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);

  const handleSearch = async () => {
    if (!zipCode || zipCode.length < 5) {
      toast.error('Please enter a valid ZIP code');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/storage-finder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          zipCode,
          unitSize: selectedSize,
          radius: parseInt(radius),
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to search for facilities');
      }

      const { data } = await response.json();
      setResults(data);
      toast.success(`Found ${data.facilities.length} facilities`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReserveClick = async (quoteId: string, reservationUrl: string) => {
    try {
      // Track the click
      await fetch(`/api/storage-finder/quotes/${quoteId}/click`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceType: window.innerWidth < 768 ? 'mobile' : 'desktop',
        }),
      });

      // Select this quote
      await fetch(`/api/storage-finder/quotes/${quoteId}/select`, {
        method: 'POST',
      });
      setSelectedQuoteId(quoteId);

      // Open reservation URL
      window.open(reservationUrl, '_blank');
    } catch (_err) {
      // Still open the URL even if tracking fails
      window.open(reservationUrl, '_blank');
    }
  };

  const getConfidenceBadge = (confidence: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'outline'> = {
      high: 'default',
      medium: 'secondary',
      low: 'outline',
    };
    return (
      <Badge variant={variants[confidence] || 'outline'}>
        {confidence.charAt(0).toUpperCase() + confidence.slice(1)} confidence
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      {/* Recommendation Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Recommended Size
            </CardTitle>
            {getConfidenceBadge(recommendation.confidence)}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Unit Size</p>
              <p className="text-2xl font-bold">{recommendation.recommendedSize}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Square Feet</p>
              <p className="text-2xl font-bold">{recommendation.squareFeet}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Containers</p>
              <p className="text-2xl font-bold">{recommendation.containerCount}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Loose Items</p>
              <p className="text-2xl font-bold">{recommendation.itemCount}</p>
            </div>
          </div>

          <div className="pt-2 border-t">
            <p className="text-sm">
              <span className="font-medium">{recommendation.description}</span>
              <span className="text-muted-foreground"> — {recommendation.typicalUse}</span>
            </p>
          </div>

          {recommendation.alternativeSizes.length > 0 && (
            <div className="pt-2 border-t">
              <p className="text-sm text-muted-foreground mb-2">Alternatives:</p>
              <div className="flex flex-wrap gap-2">
                {recommendation.alternativeSizes.map((alt) => (
                  <Button
                    key={alt.size}
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedSize(alt.size)}
                    className={selectedSize === alt.size ? 'border-primary' : ''}
                  >
                    {alt.size}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Search Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="h-5 w-5" />
            Search Facilities
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="space-y-2">
              <Label htmlFor="zipCode">ZIP Code</Label>
              <Input
                id="zipCode"
                placeholder="Enter ZIP code"
                value={zipCode}
                onChange={(e) => setZipCode(e.target.value)}
                maxLength={10}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="unitSize">Unit Size</Label>
              <Select value={selectedSize} onValueChange={setSelectedSize}>
                <SelectTrigger id="unitSize">
                  <SelectValue placeholder="Select size" />
                </SelectTrigger>
                <SelectContent>
                  {UNIT_SIZES.map((size) => (
                    <SelectItem key={size.value} value={size.value}>
                      {size.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="radius">Search Radius</Label>
              <Select value={radius} onValueChange={setRadius}>
                <SelectTrigger id="radius">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 miles</SelectItem>
                  <SelectItem value="25">25 miles</SelectItem>
                  <SelectItem value="50">50 miles</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-end">
              <Button onClick={handleSearch} disabled={isLoading} className="w-full">
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Searching...
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4 mr-2" />
                    Search
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      {results && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              {results.facilities.length} Facilities Found
            </h2>
            {results.cheapestQuote && (
              <Badge variant="secondary">
                From ${parseFloat(results.cheapestQuote.monthlyPrice).toFixed(0)}/mo
              </Badge>
            )}
          </div>

          {results.facilities.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-muted-foreground">
                No facilities found in this area. Try expanding your search radius.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {results.facilities.map((facility) => (
                <Card key={facility.facilityId} className="overflow-hidden">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg">{facility.name}</CardTitle>
                        <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {facility.distanceMiles.toFixed(1)} mi away
                        </p>
                      </div>
                      <div className="flex items-center gap-1 text-sm">
                        <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                        <span className="font-medium">{facility.rating.toFixed(1)}</span>
                        <span className="text-muted-foreground">({facility.reviewCount})</span>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      {facility.address}, {facility.city}, {facility.state} {facility.zipCode}
                    </p>

                    {/* Units */}
                    <div className="space-y-2">
                      {facility.units.map((unit, idx) => (
                        <div
                          key={idx}
                          className={`p-3 rounded-lg border ${
                            unit.unitSize === selectedSize
                              ? 'border-primary bg-primary/5'
                              : 'border-border'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{unit.unitSize}</span>
                              <span className="text-sm text-muted-foreground">
                                ({unit.squareFeet} sq ft)
                              </span>
                              {unit.unitSize === selectedSize && (
                                <Badge variant="default" className="text-xs">
                                  Recommended
                                </Badge>
                              )}
                            </div>
                            <div className="text-right">
                              {unit.firstMonthPrice ? (
                                <>
                                  <span className="text-lg font-bold">
                                    ${unit.firstMonthPrice.toFixed(0)}
                                  </span>
                                  <span className="text-sm text-muted-foreground line-through ml-1">
                                    ${unit.monthlyPrice.toFixed(0)}
                                  </span>
                                  <span className="text-sm text-muted-foreground">/mo</span>
                                </>
                              ) : (
                                <>
                                  <span className="text-lg font-bold">
                                    ${unit.monthlyPrice.toFixed(0)}
                                  </span>
                                  <span className="text-sm text-muted-foreground">/mo</span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Features */}
                          <div className="flex flex-wrap gap-2 mb-3">
                            {unit.features.climateControl && (
                              <Badge variant="outline" className="text-xs">
                                <Thermometer className="h-3 w-3 mr-1" />
                                Climate
                              </Badge>
                            )}
                            {unit.features.driveUpAccess && (
                              <Badge variant="outline" className="text-xs">
                                <Car className="h-3 w-3 mr-1" />
                                Drive-Up
                              </Badge>
                            )}
                            {unit.features.security24hr && (
                              <Badge variant="outline" className="text-xs">
                                <Lock className="h-3 w-3 mr-1" />
                                24hr Security
                              </Badge>
                            )}
                          </div>

                          {unit.promotionText && (
                            <p className="text-xs text-green-600 font-medium mb-2">
                              {unit.promotionText}
                            </p>
                          )}

                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">
                              Move-in: ${unit.moveInCost.toFixed(0)}
                            </span>
                            {unit.isAvailable ? (
                              <Button
                                size="sm"
                                onClick={() =>
                                  handleReserveClick(
                                    `${facility.facilityId}-${idx}`,
                                    unit.reservationUrl
                                  )
                                }
                              >
                                {selectedQuoteId === `${facility.facilityId}-${idx}` ? (
                                  <>
                                    <Check className="h-4 w-4 mr-1" />
                                    Selected
                                  </>
                                ) : (
                                  <>
                                    Reserve
                                    <ArrowRight className="h-4 w-4 ml-1" />
                                  </>
                                )}
                              </Button>
                            ) : (
                              <Badge variant="secondary">Unavailable</Badge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Facility Link */}
                    <div className="pt-2 border-t">
                      <a
                        href={`tel:${facility.phone}`}
                        className="text-sm text-primary hover:underline flex items-center gap-1"
                      >
                        {facility.phone}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

'use client';
import { logError } from '@/lib/error-logger';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Trash2,
  ArrowLeft,
  DollarSign,
  Plus,
  Package,
  Box,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import { differenceInMonths } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type Building = {
  id: string;
  name: string;
  type: string;
  address?: string;
  notes?: string;
  monthlyCost?: string;
  costStartDate?: string;
  locations?: Location[];
  items?: {
    id: string;
    name: string;
    category?: string;
    state?: string;
    currentLocationId?: string;
  }[];
  containers?: { id: string; name: string; type?: string; currentLocationId?: string }[];
};

type Location = {
  id: string;
  name: string;
  type?: string;
  description?: string;
  floor?: string;
};

// Helper to count items and containers per location
function getLocationCounts(
  locationId: string,
  items?: Building['items'],
  containers?: Building['containers']
) {
  const itemCount = items?.filter((i) => i.currentLocationId === locationId).length || 0;
  const containerCount = containers?.filter((c) => c.currentLocationId === locationId).length || 0;
  return { itemCount, containerCount };
}

export default function BuildingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [building, setBuilding] = useState<Building | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadBuilding() {
    try {
      const response = await fetch(`/api/buildings/${params.id}`);
      if (!response.ok) {
        throw new Error('Failed to load building');
      }
      const data = await response.json();
      setBuilding(data.data);
    } catch (err) {
      setError('Failed to load building');
      logError(err, { route: '/buildings/[id]' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBuilding();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function handleDelete() {
    if (
      !confirm(
        'Are you sure you want to delete this building? This will also delete all locations within it.'
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/buildings/${params.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete building');
      }

      router.push('/buildings');
    } catch (err) {
      alert('Failed to delete building');
      logError(err, { route: '/buildings/[id]' });
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        {/* Header skeleton */}
        <div className="flex items-center gap-4">
          <div className="h-10 w-10 bg-muted animate-pulse rounded-md" />
          <div className="flex-1 space-y-2">
            <div className="h-9 w-48 bg-muted animate-pulse rounded-md" />
            <div className="h-4 w-64 bg-muted animate-pulse rounded-md" />
          </div>
        </div>
        {/* Stats skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-card rounded-xl border py-6 px-6 shadow-sm space-y-2">
              <div className="h-4 w-16 bg-muted animate-pulse rounded-md" />
              <div className="h-8 w-12 bg-muted animate-pulse rounded-md" />
            </div>
          ))}
        </div>
        {/* Locations skeleton */}
        <div className="bg-card rounded-xl border py-6 shadow-sm">
          <div className="px-6 pb-4 flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-6 w-24 bg-muted animate-pulse rounded-md" />
              <div className="h-4 w-48 bg-muted animate-pulse rounded-md" />
            </div>
            <div className="h-9 w-28 bg-muted animate-pulse rounded-md" />
          </div>
          <div className="px-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="border rounded-lg p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 bg-muted animate-pulse rounded" />
                  <div className="flex-1 space-y-2">
                    <div className="h-5 w-3/4 bg-muted animate-pulse rounded-md" />
                    <div className="h-4 w-1/2 bg-muted animate-pulse rounded-md" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !building) {
    return (
      <div className="flex items-center justify-center py-12">
        <div
          className="text-destructive flex items-center gap-2"
          role="alert"
          aria-live="assertive"
        >
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error || 'Building not found'}</span>
        </div>
      </div>
    );
  }

  const buildingTypeLabels = {
    home: 'Home',
    storage_unit: 'Storage Unit',
    office: 'Office',
    other: 'Other',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/buildings">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">{building.name}</h1>
            <Badge variant="secondary">
              {buildingTypeLabels[building.type as keyof typeof buildingTypeLabels] ||
                building.type}
            </Badge>
          </div>
          {building.address && <p className="mt-1 text-muted-foreground">{building.address}</p>}
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={handleDelete}
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-5 w-5" />
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Locations</div>
            <div className="text-2xl font-bold mt-1">{building.locations?.length || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Items</div>
            <div className="text-2xl font-bold mt-1">{building.items?.length || 0}</div>
          </CardContent>
        </Card>
        {building.monthlyCost && (
          <Card>
            <CardContent className="pt-6">
              <div className="text-sm text-muted-foreground">Monthly Cost</div>
              <div className="text-2xl font-bold mt-1 flex items-center gap-1">
                <DollarSign className="h-5 w-5" />
                {building.monthlyCost}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Enhanced Cost Display */}
      {building.monthlyCost && parseFloat(building.monthlyCost) > 0 && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold flex items-center gap-2">
                  <DollarSign className="h-5 w-5" />
                  Storage Cost
                </h3>
                {building.costStartDate && (
                  <p className="text-sm text-muted-foreground mt-1">
                    Active since{' '}
                    {new Date(building.costStartDate).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold">
                  ${parseFloat(building.monthlyCost).toFixed(2)}
                  <span className="text-sm font-normal text-muted-foreground">/month</span>
                </p>
                {building.costStartDate && (
                  <p className="text-sm text-muted-foreground mt-1">
                    Total: $
                    {(
                      differenceInMonths(new Date(), new Date(building.costStartDate)) *
                      parseFloat(building.monthlyCost)
                    ).toFixed(2)}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Locations Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Locations</CardTitle>
            <p className="text-muted-foreground text-sm mt-1">
              Rooms, zones, and areas within this building
            </p>
          </div>
          <Button asChild>
            <Link href={`/buildings/${params.id}/locations/setup`}>
              <Plus className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Add Locations</span>
              <span className="sm:hidden">Add</span>
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {!building.locations || building.locations.length === 0 ? (
            <div className="text-center py-12 bg-muted/50 rounded-lg border-2 border-dashed">
              <MapPin className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No locations yet</p>
              <p className="text-sm text-muted-foreground mt-1">
                Add locations to organize items within this building
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {building.locations.map((location) => {
                const { itemCount, containerCount } = getLocationCounts(
                  location.id,
                  building.items,
                  building.containers
                );
                return (
                  <Link
                    key={location.id}
                    href={`/buildings/${params.id}/locations/${location.id}`}
                    className="block border rounded-lg p-4 hover:bg-accent/50 transition-colors min-h-[44px]"
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-primary/10 rounded">
                        <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium truncate">{location.name}</h3>
                        {location.type && (
                          <p className="text-sm text-muted-foreground capitalize mt-1">
                            {location.type}
                          </p>
                        )}
                        {location.floor && (
                          <p className="text-xs text-muted-foreground mt-1">{location.floor}</p>
                        )}
                        <div className="flex items-center gap-3 mt-2 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Package className="h-3.5 w-3.5" aria-hidden="true" />
                            {itemCount} item{itemCount !== 1 ? 's' : ''}
                          </span>
                          <span className="flex items-center gap-1">
                            <Box className="h-3.5 w-3.5" aria-hidden="true" />
                            {containerCount} container{containerCount !== 1 ? 's' : ''}
                          </span>
                        </div>
                      </div>
                      <ChevronRight
                        className="h-5 w-5 text-muted-foreground flex-shrink-0"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notes */}
      {building.notes && (
        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap">{building.notes}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

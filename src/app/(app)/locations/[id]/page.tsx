'use client';
import { logError } from '@/lib/error-logger';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { MapPin, Trash2, ArrowLeft, Plus, Package, Box, ChevronRight, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import type { PlaceTree } from '@/domain/types';

type LocationNode = PlaceTree[number];

export default function LocationDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [location, setLocation] = useState<LocationNode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // The place tree carries the per-area item and container counts this page shows.
  useEffect(() => {
    fetch('/api/locations')
      .then(async (response) => {
        if (!response.ok) throw new Error('Failed to load location');
        const tree: PlaceTree = (await response.json()).data;
        setLocation(tree.find((l) => l.id === params.id) ?? null);
      })
      .catch((err) => {
        setError('Failed to load location');
        logError(err, { route: '/locations/[id]' });
      })
      .finally(() => setLoading(false));
  }, [params.id]);

  async function handleDelete() {
    if (!confirm('Are you sure you want to delete this location?')) return;
    const response = await fetch(`/api/locations/${params.id}`, { method: 'DELETE' });
    if (response.ok) {
      router.push('/locations');
      return;
    }
    const body = await response.json().catch(() => ({}));
    alert(body.error || 'Failed to delete location');
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-48 bg-muted animate-pulse rounded-md" />
        <div className="h-32 bg-muted animate-pulse rounded-xl" />
      </div>
    );
  }

  if (error || !location) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-destructive flex items-center gap-2" role="alert" aria-live="assertive">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error || 'Location not found'}</span>
        </div>
      </div>
    );
  }

  const areas = location.children;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/locations">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1">
          <h1 className="page-title">{location.name}</h1>
          {location.address && <p className="mt-1 text-muted-foreground">{location.address}</p>}
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleDelete}
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
          aria-label="Delete location"
        >
          <Trash2 className="h-5 w-5" />
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Areas</div>
            <div className="text-2xl font-bold mt-1">{areas.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Items</div>
            <div className="text-2xl font-bold mt-1">{location.itemCount}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Areas</CardTitle>
            <p className="text-muted-foreground text-sm mt-1">
              Rooms, zones, and spaces within this location
            </p>
          </div>
          <Button asChild>
            <Link href={`/locations/${location.id}/areas/setup`}>
              <Plus className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Add Areas</span>
              <span className="sm:hidden">Add</span>
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {areas.length === 0 ? (
            <div className="text-center py-12 bg-muted/50 rounded-lg border-2 border-dashed">
              <MapPin className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No areas yet</p>
              <p className="text-sm text-muted-foreground mt-1">
                Add areas to organize items within this location
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {areas.map((area) => {
                const containerCount = area.children.length;
                return (
                  <Link
                    key={area.id}
                    href={`/locations/${location.id}/areas/${area.id}`}
                    className="block border rounded-lg p-4 hover:bg-accent/50 transition-colors min-h-[44px]"
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-primary/10 rounded">
                        <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium truncate">{area.name}</h3>
                        {area.description && (
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                            {area.description}
                          </p>
                        )}
                        <div className="flex items-center gap-3 mt-2 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Package className="h-3.5 w-3.5" aria-hidden="true" />
                            {area.itemCount} item{area.itemCount !== 1 ? 's' : ''}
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

      {location.description && (
        <Card>
          <CardHeader>
            <CardTitle>Description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap">{location.description}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

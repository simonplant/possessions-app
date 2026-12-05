'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Package, MapPin, ArrowLeft, Trash2, Plus, AlertCircle, Printer } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { logError } from '@/lib/error-logger';
import { ContainerLabel } from '@/components/ContainerLabel';
import type { Item, Place } from '@/domain/types';

type ContainerView = Place & { items: Item[] };

const SEPARATOR = ' › ';

export default function ContainerDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [container, setContainer] = useState<ContainerView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showLabelDialog, setShowLabelDialog] = useState(false);

  useEffect(() => {
    fetch(`/api/containers/${params.id}`)
      .then(async (response) => {
        if (!response.ok) throw new Error('Failed to load container');
        setContainer((await response.json()).data);
      })
      .catch((err) => {
        setError('Failed to load container');
        logError(err, { route: '/containers/[id]' });
      })
      .finally(() => setLoading(false));
  }, [params.id]);

  async function handleDelete() {
    if (!confirm('Are you sure you want to delete this container?')) return;
    const response = await fetch(`/api/containers/${params.id}`, { method: 'DELETE' });
    if (response.ok) {
      router.push('/containers');
      return;
    }
    const body = await response.json().catch(() => ({}));
    alert(body.error || 'Failed to delete container');
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-48 bg-muted animate-pulse rounded-md" />
        <div className="h-32 bg-muted animate-pulse rounded-xl" />
      </div>
    );
  }

  if (error || !container) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-destructive flex items-center gap-2" role="alert" aria-live="assertive">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error || 'Container not found'}</span>
        </div>
      </div>
    );
  }

  const [location, area] = container.path.split(SEPARATOR);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/containers">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1">
          <h1 className="page-title">{container.name}</h1>
          {container.label && <p className="mt-1 text-muted-foreground">Label: {container.label}</p>}
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleDelete}
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
          aria-label="Delete container"
        >
          <Trash2 className="h-5 w-5" />
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Items</div>
            <div className="text-2xl font-bold mt-1">{container.items.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 flex items-center">
            <Button
              onClick={() => setShowLabelDialog(true)}
              className="w-full"
              variant="outline"
              aria-label="Print label for this container"
            >
              <Printer className="h-4 w-4 mr-2" />
              Print Label
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Current Location</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-3">
            <MapPin className="h-5 w-5 text-primary mt-0.5" />
            <div>
              <p className="font-medium">{location}</p>
              <p className="text-sm text-muted-foreground mt-1">{area}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {container.description && (
        <Card>
          <CardHeader>
            <CardTitle>Description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap">{container.description}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Items in Container</CardTitle>
            <p className="text-muted-foreground text-sm mt-1">
              {container.items.length} item{container.items.length !== 1 ? 's' : ''}
            </p>
          </div>
          <Button asChild>
            <Link href={`/items/new?placeId=${container.id}`}>
              <Plus className="h-4 w-4 mr-2" />
              Add Item
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {container.items.length === 0 ? (
            <div className="text-center py-12 bg-muted/50 rounded-lg border-2 border-dashed">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No items in this container</p>
            </div>
          ) : (
            <div className="space-y-2">
              {container.items.map((item) => (
                <Link
                  key={item.id}
                  href={`/items/${item.id}`}
                  className="block border rounded-lg p-4 hover:bg-accent/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-medium">{item.name}</h3>
                      {item.category && (
                        <p className="text-sm text-muted-foreground mt-1">{item.category}</p>
                      )}
                    </div>
                    {item.quantity > 1 && (
                      <span className="text-sm text-muted-foreground">Qty: {item.quantity}</span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ContainerLabel
        container={{
          id: container.id,
          name: container.name,
          property: location,
          location: area,
          itemCount: container.items.length,
          description: container.description,
        }}
        isOpen={showLabelDialog}
        onClose={() => setShowLabelDialog(false)}
      />
    </div>
  );
}

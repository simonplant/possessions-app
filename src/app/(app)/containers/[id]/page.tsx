'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  Package,
  MapPin,
  ArrowLeft,
  Trash2,
  Lock,
  Unlock,
  Plus,
  AlertCircle,
  Printer,
  Camera,
  Nfc,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { logError } from '@/lib/error-logger';
import { ContainerLabel, ContainerLabelData } from '@/components/ContainerLabel';
import { CameraCapture } from '@/components/CameraCapture';
import { NfcWriteButton } from '@/components/NfcWriteButton';

type Container = {
  id: string;
  name: string;
  type?: string;
  description?: string;
  label?: string;
  isSealed: boolean;
  isPacked: boolean;
  externalPhotoUrl?: string;
  nfcTagId?: string | null;
  currentLocation?: {
    id: string;
    name: string;
  };
  currentArea?: {
    id: string;
    name: string;
  };
  items?: { id: string; name: string; category?: string; state?: string; quantity?: string }[];
};

export default function ContainerDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [container, setContainer] = useState<Container | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showLabelDialog, setShowLabelDialog] = useState(false);
  const [showSealPhotoDialog, setShowSealPhotoDialog] = useState(false);
  const [isSealing, setIsSealing] = useState(false);

  async function loadContainer() {
    try {
      const response = await fetch(`/api/containers/${params.id}`);
      if (!response.ok) {
        throw new Error('Failed to load container');
      }
      const data = await response.json();
      setContainer(data.data);
    } catch (err) {
      setError('Failed to load container');
      logError(err, { route: '/containers/[id]' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadContainer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function handleDelete() {
    if (!confirm('Are you sure you want to delete this container?')) {
      return;
    }

    try {
      const response = await fetch(`/api/containers/${params.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete container');
      }

      router.push('/containers');
    } catch (err) {
      alert('Failed to delete container');
      logError(err, { route: '/containers/[id]' });
    }
  }

  function handleSeal() {
    setShowSealPhotoDialog(true);
  }

  const handleSealWithPhoto = useCallback(
    async (imageData: string, file: File) => {
      setIsSealing(true);
      try {
        // Upload the photo first
        const formData = new FormData();
        formData.append('file', file);

        const uploadResponse = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        if (!uploadResponse.ok) {
          throw new Error('Failed to upload photo');
        }

        const uploadData = await uploadResponse.json();
        const externalPhotoUrl = uploadData.data.url;

        // Now seal the container with the photo URL
        const response = await fetch(`/api/containers/${params.id}/seal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ externalPhotoUrl }),
        });

        if (!response.ok) {
          throw new Error('Failed to seal container');
        }

        setShowSealPhotoDialog(false);
        await loadContainer();
      } catch (err) {
        alert('Failed to seal container');
        logError(err, { route: '/containers/[id]', userAction: 'sealWithPhoto' });
      } finally {
        setIsSealing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params.id]
  );

  const handleSealWithoutPhoto = useCallback(async () => {
    setIsSealing(true);
    try {
      const response = await fetch(`/api/containers/${params.id}/seal`, {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to seal container');
      }

      setShowSealPhotoDialog(false);
      await loadContainer();
    } catch (err) {
      alert('Failed to seal container');
      logError(err, { route: '/containers/[id]', userAction: 'sealWithoutPhoto' });
    } finally {
      setIsSealing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function handleUnseal() {
    try {
      const response = await fetch(`/api/containers/${params.id}/unseal`, {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to unseal container');
      }

      await loadContainer();
    } catch (err) {
      alert('Failed to unseal container');
      logError(err, { route: '/containers/[id]' });
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        {/* Header skeleton */}
        <div className="flex items-center gap-4">
          <div className="h-10 w-10 bg-muted animate-pulse rounded-md" />
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-3">
              <div className="h-9 w-48 bg-muted animate-pulse rounded-md" />
              <div className="h-6 w-16 bg-muted animate-pulse rounded-full" />
            </div>
            <div className="h-4 w-32 bg-muted animate-pulse rounded-md" />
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
        {/* Location card skeleton */}
        <div className="bg-card rounded-xl border py-6 shadow-sm">
          <div className="px-6 pb-4">
            <div className="h-5 w-32 bg-muted animate-pulse rounded-md" />
          </div>
          <div className="px-6 flex items-start gap-3">
            <div className="h-5 w-5 bg-muted animate-pulse rounded" />
            <div className="space-y-2">
              <div className="h-5 w-36 bg-muted animate-pulse rounded-md" />
              <div className="h-4 w-24 bg-muted animate-pulse rounded-md" />
            </div>
          </div>
        </div>
        {/* Items skeleton */}
        <div className="bg-card rounded-xl border py-6 shadow-sm">
          <div className="px-6 pb-4 flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-5 w-36 bg-muted animate-pulse rounded-md" />
              <div className="h-4 w-20 bg-muted animate-pulse rounded-md" />
            </div>
            <div className="h-9 w-24 bg-muted animate-pulse rounded-md" />
          </div>
          <div className="px-6 space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="border rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-2">
                    <div className="h-5 w-32 bg-muted animate-pulse rounded-md" />
                    <div className="h-4 w-20 bg-muted animate-pulse rounded-md" />
                  </div>
                  <div className="h-4 w-12 bg-muted animate-pulse rounded-md" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !container) {
    return (
      <div className="flex items-center justify-center py-12">
        <div
          className="text-destructive flex items-center gap-2"
          role="alert"
          aria-live="assertive"
        >
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error || 'Container not found'}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/containers">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="page-title">{container.name}</h1>
            {container.isSealed && (
              <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
                <Lock className="h-3 w-3 mr-1" />
                Sealed
              </Badge>
            )}
            {container.type && (
              <Badge variant="secondary" className="capitalize">
                {container.type}
              </Badge>
            )}
          </div>
          {container.label && (
            <p className="mt-1 text-muted-foreground">Label: {container.label}</p>
          )}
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

      {/* Stats and Actions */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Items</div>
            <div className="text-2xl font-bold mt-1">{container.items?.length || 0}</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Status</div>
            <div className="text-lg font-medium mt-1">{container.isSealed ? 'Sealed' : 'Open'}</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6 flex items-center">
            {container.isSealed ? (
              <Button onClick={handleUnseal} className="w-full" variant="outline">
                <Unlock className="h-4 w-4 mr-2" />
                Unseal Container
              </Button>
            ) : (
              <Button onClick={handleSeal} className="w-full bg-yellow-600 hover:bg-yellow-700">
                <Lock className="h-4 w-4 mr-2" />
                Seal for Moving
              </Button>
            )}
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

      {/* NFC Tag Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Nfc className="h-5 w-5" />
            NFC Tag
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              {container.nfcTagId ? (
                <div className="space-y-1">
                  <p className="text-sm font-medium text-green-600 dark:text-green-400">
                    NFC tag linked
                  </p>
                  <p className="text-xs text-muted-foreground font-mono">
                    Tag ID: {container.nfcTagId.slice(0, 24)}
                    {container.nfcTagId.length > 24 ? '...' : ''}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">
                    No NFC tag linked
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Write an NFC tag to identify this container by tap
                  </p>
                </div>
              )}
            </div>
            <NfcWriteButton
              containerId={container.id}
              containerName={container.name}
              currentNfcTagId={container.nfcTagId}
              onWriteSuccess={() => loadContainer()}
            />
          </div>
        </CardContent>
      </Card>

      {/* Location Info */}
      <Card>
        <CardHeader>
          <CardTitle>Current Location</CardTitle>
        </CardHeader>
        <CardContent>
          {container.currentLocation ? (
            <div className="flex items-start gap-3">
              <MapPin className="h-5 w-5 text-primary mt-0.5" />
              <div>
                <p className="font-medium">{container.currentLocation.name}</p>
                {container.currentArea && (
                  <p className="text-sm text-muted-foreground mt-1">
                    {container.currentArea.name}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground italic">Location not set</p>
          )}
        </CardContent>
      </Card>

      {/* Description */}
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

      {/* External Photo */}
      {container.externalPhotoUrl && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5" />
              Container Photo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="relative aspect-video w-full max-w-md rounded-lg overflow-hidden">
              <Image
                src={container.externalPhotoUrl}
                alt={`${container.name} exterior`}
                fill
                className="object-contain"
                sizes="(max-width: 768px) 100vw, 448px"
              />
            </div>
            <p className="text-sm text-muted-foreground mt-2">
              Exterior photo captured when container was sealed
            </p>
          </CardContent>
        </Card>
      )}

      {/* Items Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Items in Container</CardTitle>
            <p className="text-muted-foreground text-sm mt-1">
              {container.items?.length || 0} item{container.items?.length !== 1 ? 's' : ''}
            </p>
          </div>
          {!container.isSealed && (
            <Button asChild>
              <Link href={`/items/new?containerId=${container.id}`}>
                <Plus className="h-4 w-4 mr-2" />
                Add Item
              </Link>
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {!container.items || container.items.length === 0 ? (
            <div className="text-center py-12 bg-muted/50 rounded-lg border-2 border-dashed">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No items in this container</p>
              {container.isSealed && (
                <p className="text-sm text-muted-foreground mt-1">
                  Unseal the container to add items
                </p>
              )}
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
                    {item.quantity && parseInt(item.quantity) > 1 && (
                      <span className="text-sm text-muted-foreground">Qty: {item.quantity}</span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Print Label Dialog */}
      <ContainerLabel
        container={
          {
            id: container.id,
            name: container.name,
            area: container.currentArea?.name,
            location: container.currentLocation?.name,
            itemCount: container.items?.length || 0,
            description: container.description,
          } as ContainerLabelData
        }
        isOpen={showLabelDialog}
        onClose={() => setShowLabelDialog(false)}
      />

      {/* Seal Photo Capture Dialog */}
      <Dialog open={showSealPhotoDialog} onOpenChange={setShowSealPhotoDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Take photo of sealed container</DialogTitle>
            <DialogDescription>
              Capture the exterior of the container showing any labels or QR codes. This helps
              identify the container during moves and retrieval.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <CameraCapture
              onCapture={handleSealWithPhoto}
              onCancel={() => setShowSealPhotoDialog(false)}
              label="Container exterior photo"
            />
            <div className="flex justify-center">
              <Button
                variant="ghost"
                onClick={handleSealWithoutPhoto}
                disabled={isSealing}
                className="text-muted-foreground"
              >
                Skip photo and seal anyway
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

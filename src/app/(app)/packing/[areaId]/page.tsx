'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  Package,
  ArrowLeft,
  QrCode,
  Nfc,
  Check,
  Box,
  ChevronRight,
  PackageCheck,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { QRScanner, QRScanResult } from '@/components/QRScanner';
import { NfcScanner, NfcScannerResult } from '@/components/NfcScanner';
import { logError } from '@/lib/error-logger';

type Item = {
  id: string;
  name: string;
  category?: string;
  state: string;
  photoUrl?: string;
  currentContainerId?: string;
  currentContainer?: {
    id: string;
    name: string;
  };
};

type Container = {
  id: string;
  name: string;
  type?: string;
  isSealed: boolean;
  items?: { id: string }[];
};

type Area = {
  id: string;
  name: string;
  type?: string;
  location?: {
    id: string;
    name: string;
  };
  items: Item[];
  containers: Container[];
};

type PackingProgress = {
  totalItems: number;
  packedItems: number;
  percentPacked: number;
};

export default function PackingModePage() {
  const params = useParams();
  const router = useRouter();
  const areaId = params.areaId as string;

  const [area, setArea] = useState<Area | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Scanning state
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [showNfcScanner, setShowNfcScanner] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [packingItemId, setPackingItemId] = useState<string | null>(null);

  // Container selection dialog
  const [showContainerPicker, setShowContainerPicker] = useState(false);

  // Calculate progress
  const progress: PackingProgress = {
    totalItems: area?.items?.length || 0,
    packedItems: area?.items?.filter((i) => i.state === 'PACKED').length || 0,
    percentPacked: 0,
  };
  if (progress.totalItems > 0) {
    progress.percentPacked = Math.round((progress.packedItems / progress.totalItems) * 100);
  }

  // Filter unpacked items for display
  const unpackedItems = area?.items?.filter((i) => i.state !== 'PACKED') || [];
  const packedItems = area?.items?.filter((i) => i.state === 'PACKED') || [];

  const loadArea = useCallback(async () => {
    try {
      const response = await fetch(`/api/areas/${areaId}`);
      if (!response.ok) {
        throw new Error('Failed to load area');
      }
      const data = await response.json();
      setArea(data.data);
    } catch (err) {
      setError('Failed to load room data');
      logError(err, { route: '/packing/[areaId]', userAction: 'loadArea' });
    } finally {
      setLoading(false);
    }
  }, [areaId]);

  useEffect(() => {
    loadArea();
  }, [loadArea]);

  // Pack item to container
  const packItemToContainer = useCallback(
    async (itemId: string, containerId: string) => {
      setPackingItemId(itemId);
      try {
        const response = await fetch(`/api/items/${itemId}/pack`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ containerId }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Failed to pack item');
        }

        // Refresh area data to show updated state
        await loadArea();
        setSelectedItemId(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to pack item';
        alert(message);
        logError(err, {
          route: '/packing/[areaId]',
          userAction: 'packItemToContainer',
          metadata: { itemId, containerId },
        });
      } finally {
        setPackingItemId(null);
      }
    },
    [loadArea]
  );

  // Handle QR scan result
  const handleQRScan = useCallback(
    async (result: QRScanResult) => {
      setShowQRScanner(false);

      if (result.isAppQR && result.containerId && selectedItemId) {
        await packItemToContainer(selectedItemId, result.containerId);
      } else if (!result.isAppQR) {
        alert('This QR code is not a valid container code. Please scan a container QR code.');
      }
    },
    [selectedItemId, packItemToContainer]
  );

  // Handle NFC scan result
  const handleNfcScan = useCallback(
    async (result: NfcScannerResult) => {
      setShowNfcScanner(false);

      if (result.success && result.containerId && selectedItemId) {
        await packItemToContainer(selectedItemId, result.containerId);
      } else if (result.success && !result.containerId) {
        alert('This NFC tag is not linked to a container. Please use a linked tag.');
      }
    },
    [selectedItemId, packItemToContainer]
  );

  // Start packing flow for an item
  const startPacking = (itemId: string) => {
    setSelectedItemId(itemId);
    setShowContainerPicker(true);
  };

  // Select container from picker
  const selectContainer = async (containerId: string) => {
    setShowContainerPicker(false);
    if (selectedItemId) {
      await packItemToContainer(selectedItemId, containerId);
    }
  };

  // Start scanning for container
  const startQRScan = () => {
    setShowContainerPicker(false);
    setShowQRScanner(true);
  };

  const startNfcScan = () => {
    setShowContainerPicker(false);
    setShowNfcScanner(true);
  };

  if (loading) {
    return (
      <div className="space-y-6 p-4">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-10" />
          <Skeleton className="h-8 w-48" />
        </div>
        <Skeleton className="h-24 w-full" />
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !area) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <Package className="h-12 w-12 text-muted-foreground" />
        <p className="text-destructive">{error || 'Room not found'}</p>
        <Button variant="outline" onClick={() => router.back()}>
          Go Back
        </Button>
      </div>
    );
  }

  // Get unsealed containers for the picker
  const availableContainers = area.containers?.filter((c) => !c.isSealed) || [];

  return (
    <div className="min-h-screen pb-24">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-background border-b">
        <div className="flex items-center gap-4 p-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href={`/locations/${area.location?.id}/areas/${areaId}`}>
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div className="flex-1">
            <h1 className="text-xl font-bold">Pack {area.name}</h1>
            <p className="text-sm text-muted-foreground">
              {area.location?.name}
            </p>
          </div>
        </div>
      </div>

      {/* Progress Card */}
      <div className="p-4">
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-5 w-5 text-primary" />
                <span className="font-medium">Packing Progress</span>
              </div>
              <Badge variant={progress.percentPacked === 100 ? 'default' : 'secondary'}>
                {progress.percentPacked}%
              </Badge>
            </div>
            <div className="w-full h-3 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-500"
                style={{ width: `${progress.percentPacked}%` }}
              />
            </div>
            <p className="text-sm text-muted-foreground mt-2">
              {progress.packedItems} of {progress.totalItems} items packed
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Containers in this room */}
      {area.containers && area.containers.length > 0 && (
        <div className="px-4 mb-6">
          <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <Box className="h-5 w-5" />
            Containers ({area.containers.length})
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {area.containers.map((container) => (
              <Link
                key={container.id}
                href={`/containers/${container.id}`}
                className="flex-shrink-0 w-32 p-3 bg-card border rounded-lg hover:border-primary/50 transition-colors"
              >
                <Box className="h-6 w-6 text-orange-500 mb-2" />
                <p className="font-medium text-sm truncate">{container.name}</p>
                <p className="text-xs text-muted-foreground">
                  {container.items?.length || 0} items
                </p>
                {container.isSealed && (
                  <Badge variant="outline" className="mt-1 text-xs">
                    Sealed
                  </Badge>
                )}
              </Link>
            ))}
            <Link
              href={`/containers/new?areaId=${areaId}`}
              className="flex-shrink-0 w-32 p-3 border-2 border-dashed rounded-lg flex flex-col items-center justify-center text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors"
            >
              <Plus className="h-6 w-6 mb-1" />
              <span className="text-sm">Add Box</span>
            </Link>
          </div>
        </div>
      )}

      {/* Items to Pack */}
      <div className="px-4">
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <Package className="h-5 w-5" />
          Items to Pack ({unpackedItems.length})
        </h2>

        {unpackedItems.length === 0 ? (
          <Card className="border-2 border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <PackageCheck className="h-12 w-12 text-green-500 mb-4" />
              <p className="text-lg font-medium">All items packed!</p>
              <p className="text-muted-foreground text-sm">
                This room is ready for moving
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {unpackedItems.map((item) => (
              <Card
                key={item.id}
                className={`transition-all ${packingItemId === item.id ? 'opacity-50' : ''}`}
              >
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    {item.photoUrl ? (
                      <div className="relative h-14 w-14 rounded-lg overflow-hidden flex-shrink-0">
                        <Image
                          src={item.photoUrl}
                          alt={item.name}
                          fill
                          className="object-cover"
                          sizes="56px"
                        />
                      </div>
                    ) : (
                      <div className="h-14 w-14 bg-muted rounded-lg flex items-center justify-center flex-shrink-0">
                        <Package className="h-6 w-6 text-muted-foreground" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{item.name}</p>
                      {item.category && (
                        <p className="text-sm text-muted-foreground">{item.category}</p>
                      )}
                    </div>
                    <Button
                      size="sm"
                      onClick={() => startPacking(item.id)}
                      disabled={packingItemId === item.id}
                      className="flex-shrink-0"
                    >
                      {packingItemId === item.id ? (
                        'Packing...'
                      ) : (
                        <>
                          <Box className="h-4 w-4 mr-1" />
                          Pack
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Packed Items (Collapsible) */}
      {packedItems.length > 0 && (
        <div className="px-4 mt-6">
          <details className="group">
            <summary className="flex items-center gap-2 cursor-pointer list-none">
              <ChevronRight className="h-5 w-5 transition-transform group-open:rotate-90" />
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Check className="h-5 w-5 text-green-500" />
                Packed ({packedItems.length})
              </h2>
            </summary>
            <div className="mt-3 space-y-2">
              {packedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 p-3 bg-green-50 dark:bg-green-950/20 rounded-lg"
                >
                  <Check className="h-5 w-5 text-green-500 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{item.name}</p>
                    {item.currentContainer && (
                      <p className="text-sm text-muted-foreground">
                        in {item.currentContainer.name}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </details>
        </div>
      )}

      {/* Container Selection Dialog */}
      <Dialog open={showContainerPicker} onOpenChange={setShowContainerPicker}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Select Container</DialogTitle>
            <DialogDescription>
              Choose a container to pack this item into, or scan a container QR/NFC tag.
            </DialogDescription>
          </DialogHeader>

          {/* Scan Buttons */}
          <div className="flex gap-3 mb-4">
            <Button
              variant="outline"
              className="flex-1"
              onClick={startQRScan}
            >
              <QrCode className="h-4 w-4 mr-2" />
              Scan QR
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              onClick={startNfcScan}
            >
              <Nfc className="h-4 w-4 mr-2" />
              Scan NFC
            </Button>
          </div>

          {/* Container List */}
          {availableContainers.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {availableContainers.map((container) => (
                <button
                  key={container.id}
                  onClick={() => selectContainer(container.id)}
                  className="w-full flex items-center gap-3 p-3 rounded-lg border hover:bg-accent/50 transition-colors text-left"
                >
                  <Box className="h-5 w-5 text-orange-500" />
                  <div className="flex-1">
                    <p className="font-medium">{container.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {container.items?.length || 0} items
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                </button>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 text-muted-foreground">
              <Box className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>No open containers in this room</p>
              <Button asChild variant="link" className="mt-2">
                <Link href={`/containers/new?areaId=${areaId}`}>
                  <Plus className="h-4 w-4 mr-1" />
                  Create Container
                </Link>
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* QR Scanner */}
      {showQRScanner && (
        <QRScanner
          onScan={handleQRScan}
          onClose={() => {
            setShowQRScanner(false);
            setShowContainerPicker(true);
          }}
        />
      )}

      {/* NFC Scanner */}
      {showNfcScanner && (
        <NfcScanner
          onScan={handleNfcScan}
          onClose={() => {
            setShowNfcScanner(false);
            setShowContainerPicker(true);
          }}
        />
      )}
    </div>
  );
}

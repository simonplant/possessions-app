'use client';

import { logError } from '@/lib/error-logger';
import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Truck,
  Package,
  RefreshCw,
  QrCode,
  X,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QRScanner, QRScanResult } from '@/components/QRScanner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type LoadingStatus = 'pending' | 'loaded' | 'missing';

type LoadingContainer = {
  id: string;
  name: string;
  type: string | null;
  description: string | null;
  isSealed: boolean;
  status: LoadingStatus;
  loadedAt?: string;
  loadingOrder: number;
  itemCount: number;
};

type LoadingState = {
  projectId: string;
  projectName: string;
  fromBuildingId: string | null;
  fromBuildingName: string;
  toBuildingId: string | null;
  toBuildingName: string;
  moveDate: string | null;
  containers: LoadingContainer[];
  loadedCount: number;
  totalCount: number;
  progress: number;
  startedAt?: string;
  completedAt?: string;
};

type LoadingManifest = {
  projectId: string;
  projectName: string;
  fromBuilding: string;
  toBuilding: string;
  moveDate: string | null;
  generatedAt: string;
  containers: Array<{
    containerName: string;
    containerType: string | null;
    itemCount: number;
    loadedAt: string | null;
    loadingOrder: number;
  }>;
  totalContainers: number;
  loadedContainers: number;
  missingContainers: string[];
};

export default function LoadingVerificationPage() {
  const params = useParams();
  const router = useRouter();
  const [state, setState] = useState<LoadingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingContainer, setUpdatingContainer] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);
  const [showManifestDialog, setShowManifestDialog] = useState(false);
  const [manifest, setManifest] = useState<LoadingManifest | null>(null);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadState = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/moves/${params.id}/loading`);
      if (!response.ok) {
        if (response.status === 404) {
          setError('Project not found');
          return;
        }
        throw new Error('Failed to load loading state');
      }
      const data = await response.json();
      setState(data.data);
    } catch (err) {
      setError('Failed to load loading verification state');
      logError(err, { route: '/moves/[id]/loading' });
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  async function toggleContainer(containerId: string, currentlyLoaded: boolean) {
    if (updatingContainer) return;

    setUpdatingContainer(containerId);
    try {
      const response = await fetch(`/api/moves/${params.id}/loading/${containerId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isLoaded: !currentlyLoaded }),
      });

      if (!response.ok) throw new Error('Failed to update container');

      // Optimistically update the UI
      setState((prev) => {
        if (!prev) return prev;

        const updatedContainers = prev.containers.map((container) =>
          container.id === containerId
            ? {
                ...container,
                status: (!currentlyLoaded ? 'loaded' : 'pending') as LoadingStatus,
                loadedAt: !currentlyLoaded ? new Date().toISOString() : undefined,
              }
            : container
        );

        const loadedCount = updatedContainers.filter((c) => c.status === 'loaded').length;

        return {
          ...prev,
          containers: updatedContainers,
          loadedCount,
          progress: Math.round((loadedCount / prev.totalCount) * 100),
        };
      });
    } catch (err) {
      logError(err, { route: '/moves/[id]/loading', userAction: 'toggleContainer' });
      loadState();
    } finally {
      setUpdatingContainer(null);
    }
  }

  async function handleQRScan(result: QRScanResult) {
    setShowScanner(false);

    if (!result.isAppQR || !result.containerId) {
      setScanFeedback({ type: 'error', message: 'This QR code is not a Possessions container' });
      setTimeout(() => setScanFeedback(null), 3000);
      return;
    }

    // Check if container is in our list
    const container = state?.containers.find((c) => c.id === result.containerId);
    if (!container) {
      setScanFeedback({ type: 'error', message: 'This container is not part of this move' });
      setTimeout(() => setScanFeedback(null), 3000);
      return;
    }

    if (container.status === 'loaded') {
      setScanFeedback({ type: 'error', message: `${container.name} is already marked as loaded` });
      setTimeout(() => setScanFeedback(null), 3000);
      return;
    }

    // Mark as loaded
    setUpdatingContainer(result.containerId);
    try {
      const response = await fetch(`/api/moves/${params.id}/loading`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ containerId: result.containerId }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to mark container as loaded');
      }

      setScanFeedback({ type: 'success', message: `${container.name} marked as loaded!` });
      setTimeout(() => setScanFeedback(null), 3000);

      // Update state
      setState((prev) => {
        if (!prev) return prev;

        const updatedContainers = prev.containers.map((c) =>
          c.id === result.containerId
            ? { ...c, status: 'loaded' as LoadingStatus, loadedAt: new Date().toISOString() }
            : c
        );

        const loadedCount = updatedContainers.filter((c) => c.status === 'loaded').length;

        return {
          ...prev,
          containers: updatedContainers,
          loadedCount,
          progress: Math.round((loadedCount / prev.totalCount) * 100),
        };
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to mark container as loaded';
      setScanFeedback({ type: 'error', message });
      setTimeout(() => setScanFeedback(null), 3000);
      logError(err, { route: '/moves/[id]/loading', userAction: 'handleQRScan' });
    } finally {
      setUpdatingContainer(null);
    }
  }

  async function handleCancel() {
    try {
      const response = await fetch(`/api/moves/${params.id}/loading`, {
        method: 'DELETE',
      });

      if (!response.ok) throw new Error('Failed to cancel loading');

      router.push(`/moves/${params.id}`);
    } catch (err) {
      logError(err, { route: '/moves/[id]/loading', userAction: 'handleCancel' });
      setError('Failed to cancel loading workflow');
    }
  }

  async function handleComplete() {
    try {
      const response = await fetch(`/api/moves/${params.id}/loading/complete`, {
        method: 'POST',
      });

      if (!response.ok) throw new Error('Failed to complete loading');

      const data = await response.json();
      setManifest(data.data.manifest);
      setShowCompleteDialog(false);
      setShowManifestDialog(true);
    } catch (err) {
      logError(err, { route: '/moves/[id]/loading', userAction: 'handleComplete' });
      setError('Failed to complete loading workflow');
    }
  }

  async function loadManifest() {
    try {
      const response = await fetch(`/api/moves/${params.id}/loading/manifest`);
      if (!response.ok) throw new Error('Failed to load manifest');

      const data = await response.json();
      setManifest(data.data);
      setShowManifestDialog(true);
    } catch (err) {
      logError(err, { route: '/moves/[id]/loading', userAction: 'loadManifest' });
    }
  }

  if (loading && !state) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-muted-foreground">Loading verification state...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-muted flex flex-col items-center justify-center gap-4">
        <div className="text-destructive">{error}</div>
        <button onClick={() => router.push('/moves')} className="text-primary hover:underline">
          Back to moves
        </button>
      </div>
    );
  }

  if (!state) {
    return null;
  }

  const pendingContainers = state.containers.filter((c) => c.status === 'pending');
  const loadedContainers = state.containers.filter((c) => c.status === 'loaded');

  return (
    <div className="min-h-screen bg-muted">
      {/* QR Scanner Modal */}
      {showScanner && (
        <QRScanner onScan={handleQRScan} onClose={() => setShowScanner(false)} autoClose={true} />
      )}

      {/* Scan Feedback Toast */}
      {scanFeedback && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 ${
            scanFeedback.type === 'success'
              ? 'bg-green-600 text-white'
              : 'bg-destructive text-white'
          }`}
        >
          {scanFeedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5" />
          ) : (
            <AlertCircle className="w-5 h-5" />
          )}
          {scanFeedback.message}
        </div>
      )}

      {/* Header */}
      <div className="bg-background border-b border-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4 mb-4">
            <Link
              href={`/moves/${params.id}`}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-foreground">Loading Verification</h1>
              <p className="text-sm text-muted-foreground mt-1">{state.projectName}</p>
            </div>

            <button
              onClick={() => loadState()}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
              title="Refresh"
            >
              <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Move Info */}
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
            <Package className="w-4 h-4" />
            <span>{state.fromBuildingName}</span>
            <span>→</span>
            <span>{state.toBuildingName}</span>
          </div>

          {/* Progress Bar */}
          <div className="mt-4">
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-muted-foreground font-medium">
                {state.loadedCount} of {state.totalCount} containers loaded
              </span>
              <span className="text-foreground font-bold">{state.progress}%</span>
            </div>
            <div className="w-full bg-muted rounded-full h-3">
              <div
                className="bg-green-600 h-3 rounded-full transition-all duration-300"
                style={{ width: `${state.progress}%` }}
              />
            </div>
          </div>

          {/* QR Scan Button */}
          <div className="mt-6">
            <Button
              onClick={() => setShowScanner(true)}
              className="w-full py-6 text-lg"
              size="lg"
            >
              <QrCode className="w-6 h-6 mr-3" />
              Scan Container QR Code
            </Button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {state.containers.length === 0 ? (
          <div className="bg-background rounded-lg border border-border p-12 text-center">
            <Package className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-foreground mb-2">No containers to load</h2>
            <p className="text-muted-foreground">
              There are no containers at the source building for this move.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Pending Containers */}
            {pendingContainers.length > 0 && (
              <div className="bg-background rounded-lg border border-border overflow-hidden">
                <div className="px-6 py-4 bg-amber-50 border-b border-amber-200">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                    <h2 className="text-lg font-semibold text-amber-900">
                      Pending ({pendingContainers.length})
                    </h2>
                  </div>
                </div>

                <div className="divide-y divide-gray-100">
                  {pendingContainers.map((container) => {
                    const isUpdating = updatingContainer === container.id;

                    return (
                      <div
                        key={container.id}
                        className="flex items-center gap-4 p-4 hover:bg-muted"
                      >
                        <button
                          onClick={() => toggleContainer(container.id, false)}
                          disabled={isUpdating}
                          className="flex-shrink-0 disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
                          aria-label={`Mark ${container.name} as loaded`}
                        >
                          <Circle className="w-6 h-6 text-muted-foreground hover:text-green-600" />
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{container.name}</span>
                            <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full">
                              #{container.loadingOrder}
                            </span>
                            {container.isSealed && (
                              <span className="text-xs px-2 py-0.5 bg-muted text-muted-foreground rounded-full">
                                Sealed
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            {container.itemCount} item{container.itemCount !== 1 ? 's' : ''}
                            {container.type && ` · ${container.type}`}
                          </p>
                        </div>

                        <Link
                          href={`/containers/${container.id}`}
                          className="text-sm text-primary hover:underline"
                        >
                          View
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Loaded Containers */}
            {loadedContainers.length > 0 && (
              <div className="bg-background rounded-lg border border-border overflow-hidden">
                <div className="px-6 py-4 bg-green-50 border-b border-green-200">
                  <div className="flex items-center gap-3">
                    <Truck className="w-5 h-5 text-green-600" />
                    <h2 className="text-lg font-semibold text-green-900">
                      Loaded ({loadedContainers.length})
                    </h2>
                  </div>
                </div>

                <div className="divide-y divide-gray-100">
                  {loadedContainers.map((container) => {
                    const isUpdating = updatingContainer === container.id;

                    return (
                      <div
                        key={container.id}
                        className="flex items-center gap-4 p-4 bg-green-50/50"
                      >
                        <button
                          onClick={() => toggleContainer(container.id, true)}
                          disabled={isUpdating}
                          className="flex-shrink-0 disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
                          aria-label={`Unmark ${container.name} as loaded`}
                        >
                          <CheckCircle2 className="w-6 h-6 text-green-600" />
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-muted-foreground">{container.name}</span>
                            <span className="text-xs px-2 py-0.5 bg-green-100 text-green-800 rounded-full">
                              Loaded
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            {container.itemCount} item{container.itemCount !== 1 ? 's' : ''}
                            {container.loadedAt &&
                              ` · Loaded at ${new Date(container.loadedAt).toLocaleTimeString()}`}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-8 flex flex-col sm:flex-row gap-4">
          <Button
            variant="outline"
            onClick={() => setShowCancelDialog(true)}
            className="flex-1"
          >
            <X className="w-4 h-4 mr-2" />
            Cancel Loading
          </Button>

          <Button variant="outline" onClick={loadManifest} className="flex-1">
            <FileText className="w-4 h-4 mr-2" />
            View Manifest
          </Button>

          <Button
            onClick={() => setShowCompleteDialog(true)}
            disabled={state.loadedCount === 0}
            className="flex-1"
          >
            <Truck className="w-4 h-4 mr-2" />
            Complete Loading
          </Button>
        </div>
      </div>

      {/* Cancel Dialog */}
      <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Loading Verification?</DialogTitle>
            <DialogDescription>
              This will reset the loading progress. All containers marked as loaded will be
              reverted to their previous state. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCancelDialog(false)}>
              Keep Loading
            </Button>
            <Button variant="destructive" onClick={handleCancel}>
              Cancel Loading
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Complete Dialog */}
      <Dialog open={showCompleteDialog} onOpenChange={setShowCompleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Complete Loading?</DialogTitle>
            <DialogDescription>
              {pendingContainers.length > 0 ? (
                <>
                  <span className="text-amber-600 font-medium">
                    {pendingContainers.length} container
                    {pendingContainers.length !== 1 ? 's' : ''} not yet loaded.
                  </span>
                  <br />
                  Are you sure you want to complete the loading verification?
                </>
              ) : (
                'All containers have been loaded. Complete the loading verification?'
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCompleteDialog(false)}>
              Continue Loading
            </Button>
            <Button onClick={handleComplete}>Complete Loading</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manifest Dialog */}
      <Dialog open={showManifestDialog} onOpenChange={setShowManifestDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Loading Manifest</DialogTitle>
            <DialogDescription>
              {manifest?.projectName} - {manifest?.fromBuilding} → {manifest?.toBuilding}
            </DialogDescription>
          </DialogHeader>

          {manifest && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="bg-muted p-3 rounded-lg">
                  <p className="text-muted-foreground">Total Containers</p>
                  <p className="text-2xl font-bold">{manifest.totalContainers}</p>
                </div>
                <div className="bg-green-50 p-3 rounded-lg">
                  <p className="text-muted-foreground">Loaded</p>
                  <p className="text-2xl font-bold text-green-600">{manifest.loadedContainers}</p>
                </div>
              </div>

              {manifest.missingContainers.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <h4 className="font-semibold text-amber-800 mb-2">
                    Missing Containers ({manifest.missingContainers.length})
                  </h4>
                  <ul className="text-sm text-amber-700 space-y-1">
                    {manifest.missingContainers.map((name, i) => (
                      <li key={i}>• {name}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h4 className="font-semibold mb-2">Loaded Containers</h4>
                <div className="border rounded-lg divide-y">
                  {manifest.containers.map((container, i) => (
                    <div key={i} className="p-3 flex justify-between items-center text-sm">
                      <div>
                        <span className="font-medium">{container.containerName}</span>
                        <span className="text-muted-foreground ml-2">
                          ({container.itemCount} item{container.itemCount !== 1 ? 's' : ''})
                        </span>
                      </div>
                      {container.loadedAt && (
                        <span className="text-muted-foreground">
                          {new Date(container.loadedAt).toLocaleTimeString()}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-xs text-muted-foreground text-center">
                Generated: {new Date(manifest.generatedAt).toLocaleString()}
              </p>
            </div>
          )}

          <DialogFooter>
            <Button onClick={() => setShowManifestDialog(false)}>Close</Button>
            {state?.completedAt && (
              <Button variant="outline" onClick={() => router.push(`/moves/${params.id}`)}>
                Back to Move
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

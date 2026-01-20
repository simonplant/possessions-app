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
  MapPin,
  Package,
  RefreshCw,
  QrCode,
  X,
  FileText,
  AlertCircle,
  XCircle,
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

type ArrivalStatus = 'pending' | 'arrived' | 'missing';

type ArrivalContainer = {
  id: string;
  name: string;
  type: string | null;
  description: string | null;
  isSealed: boolean;
  status: ArrivalStatus;
  arrivedAt?: string;
  loadedAt?: string;
  arrivalOrder: number;
  itemCount: number;
};

type ArrivalState = {
  projectId: string;
  projectName: string;
  fromLocationId: string | null;
  fromLocationName: string;
  toLocationId: string | null;
  toLocationName: string;
  moveDate: string | null;
  containers: ArrivalContainer[];
  arrivedCount: number;
  missingCount: number;
  totalCount: number;
  progress: number;
  startedAt?: string;
  completedAt?: string;
};

type ArrivalReport = {
  projectId: string;
  projectName: string;
  fromLocation: string;
  toLocation: string;
  moveDate: string | null;
  generatedAt: string;
  summary: {
    loadedCount: number;
    arrivedCount: number;
    missingCount: number;
  };
  arrivedContainers: Array<{
    containerName: string;
    containerType: string | null;
    itemCount: number;
    loadedAt: string | null;
    arrivedAt: string | null;
    arrivalOrder: number;
  }>;
  missingContainers: string[];
  discrepancies: string[];
};

export default function ArrivalVerificationPage() {
  const params = useParams();
  const router = useRouter();
  const [state, setState] = useState<ArrivalState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingContainer, setUpdatingContainer] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [report, setReport] = useState<ArrivalReport | null>(null);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);

  const loadState = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/moves/${params.id}/arrival`);
      if (!response.ok) {
        if (response.status === 404) {
          setError('Project not found or loading verification not completed');
          return;
        }
        throw new Error('Failed to load arrival state');
      }
      const data = await response.json();
      setState(data.data);
    } catch (err) {
      setError('Failed to load arrival verification state');
      logError(err, { route: '/moves/[id]/arrival' });
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  async function updateContainerStatus(containerId: string, newStatus: ArrivalStatus) {
    if (updatingContainer) return;

    setUpdatingContainer(containerId);
    try {
      const response = await fetch(`/api/moves/${params.id}/arrival/${containerId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) throw new Error('Failed to update container');

      // Optimistically update the UI
      setState((prev) => {
        if (!prev) return prev;

        const updatedContainers = prev.containers.map((container) =>
          container.id === containerId
            ? {
                ...container,
                status: newStatus,
                arrivedAt: newStatus === 'arrived' ? new Date().toISOString() : undefined,
              }
            : container
        );

        const arrivedCount = updatedContainers.filter((c) => c.status === 'arrived').length;
        const missingCount = updatedContainers.filter((c) => c.status === 'missing').length;

        return {
          ...prev,
          containers: updatedContainers,
          arrivedCount,
          missingCount,
          progress: Math.round((arrivedCount / prev.totalCount) * 100),
        };
      });
    } catch (err) {
      logError(err, { route: '/moves/[id]/arrival', userAction: 'updateContainerStatus' });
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
      setScanFeedback({ type: 'error', message: 'This container was not loaded for this move' });
      setTimeout(() => setScanFeedback(null), 3000);
      return;
    }

    if (container.status === 'arrived') {
      setScanFeedback({ type: 'warning', message: `${container.name} is already marked as arrived` });
      setTimeout(() => setScanFeedback(null), 3000);
      return;
    }

    // Mark as arrived
    setUpdatingContainer(result.containerId);
    try {
      const response = await fetch(`/api/moves/${params.id}/arrival`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ containerId: result.containerId }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to mark container as arrived');
      }

      setScanFeedback({ type: 'success', message: `${container.name} marked as arrived!` });
      setTimeout(() => setScanFeedback(null), 3000);

      // Update state
      setState((prev) => {
        if (!prev) return prev;

        const updatedContainers = prev.containers.map((c) =>
          c.id === result.containerId
            ? { ...c, status: 'arrived' as ArrivalStatus, arrivedAt: new Date().toISOString() }
            : c
        );

        const arrivedCount = updatedContainers.filter((c) => c.status === 'arrived').length;
        const missingCount = updatedContainers.filter((c) => c.status === 'missing').length;

        return {
          ...prev,
          containers: updatedContainers,
          arrivedCount,
          missingCount,
          progress: Math.round((arrivedCount / prev.totalCount) * 100),
        };
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to mark container as arrived';
      setScanFeedback({ type: 'error', message });
      setTimeout(() => setScanFeedback(null), 3000);
      logError(err, { route: '/moves/[id]/arrival', userAction: 'handleQRScan' });
    } finally {
      setUpdatingContainer(null);
    }
  }

  async function handleCancel() {
    try {
      const response = await fetch(`/api/moves/${params.id}/arrival`, {
        method: 'DELETE',
      });

      if (!response.ok) throw new Error('Failed to cancel arrival');

      router.push(`/moves/${params.id}`);
    } catch (err) {
      logError(err, { route: '/moves/[id]/arrival', userAction: 'handleCancel' });
      setError('Failed to cancel arrival workflow');
    }
  }

  async function handleComplete() {
    try {
      const response = await fetch(`/api/moves/${params.id}/arrival/complete`, {
        method: 'POST',
      });

      if (!response.ok) throw new Error('Failed to complete arrival');

      const data = await response.json();
      setReport(data.data.report);
      setShowCompleteDialog(false);
      setShowReportDialog(true);
    } catch (err) {
      logError(err, { route: '/moves/[id]/arrival', userAction: 'handleComplete' });
      setError('Failed to complete arrival workflow');
    }
  }

  async function loadReport() {
    try {
      const response = await fetch(`/api/moves/${params.id}/arrival/report`);
      if (!response.ok) throw new Error('Failed to load report');

      const data = await response.json();
      setReport(data.data);
      setShowReportDialog(true);
    } catch (err) {
      logError(err, { route: '/moves/[id]/arrival', userAction: 'loadReport' });
    }
  }

  if (loading && !state) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-muted-foreground">Loading arrival verification state...</div>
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
  const arrivedContainers = state.containers.filter((c) => c.status === 'arrived');
  const missingContainers = state.containers.filter((c) => c.status === 'missing');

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
              : scanFeedback.type === 'warning'
                ? 'bg-amber-600 text-white'
                : 'bg-destructive text-white'
          }`}
        >
          {scanFeedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5" />
          ) : scanFeedback.type === 'warning' ? (
            <AlertTriangle className="w-5 h-5" />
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
              <h1 className="text-2xl font-bold text-foreground">Arrival Verification</h1>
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
            <span>{state.fromLocationName}</span>
            <span>→</span>
            <MapPin className="w-4 h-4" />
            <span>{state.toLocationName}</span>
          </div>

          {/* Progress Bar */}
          <div className="mt-4">
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-muted-foreground font-medium">
                {state.arrivedCount} of {state.totalCount} containers arrived
                {state.missingCount > 0 && (
                  <span className="text-destructive ml-2">({state.missingCount} missing)</span>
                )}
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
            <h2 className="text-lg font-semibold text-foreground mb-2">No containers to verify</h2>
            <p className="text-muted-foreground">
              No containers were loaded in the loading verification step.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Missing Containers Alert */}
            {missingContainers.length > 0 && (
              <div className="bg-red-50 rounded-lg border border-red-200 overflow-hidden">
                <div className="px-6 py-4 bg-red-100 border-b border-red-200">
                  <div className="flex items-center gap-3">
                    <XCircle className="w-5 h-5 text-destructive" />
                    <h2 className="text-lg font-semibold text-red-900">
                      Missing ({missingContainers.length})
                    </h2>
                  </div>
                </div>

                <div className="divide-y divide-red-100">
                  {missingContainers.map((container) => {
                    const isUpdating = updatingContainer === container.id;

                    return (
                      <div
                        key={container.id}
                        className="flex items-center gap-4 p-4 bg-red-50/50"
                      >
                        <XCircle className="w-6 h-6 text-destructive flex-shrink-0" />

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{container.name}</span>
                            <span className="text-xs px-2 py-0.5 bg-red-100 text-red-800 rounded-full">
                              Missing
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            {container.itemCount} item{container.itemCount !== 1 ? 's' : ''}
                            {container.type && ` · ${container.type}`}
                          </p>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => updateContainerStatus(container.id, 'pending')}
                          disabled={isUpdating}
                        >
                          Unflag
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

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
                          onClick={() => updateContainerStatus(container.id, 'arrived')}
                          disabled={isUpdating}
                          className="flex-shrink-0 disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
                          aria-label={`Mark ${container.name} as arrived`}
                        >
                          <Circle className="w-6 h-6 text-muted-foreground hover:text-green-600" />
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{container.name}</span>
                            <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full">
                              #{container.arrivalOrder}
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
                            {container.loadedAt &&
                              ` · Loaded ${new Date(container.loadedAt).toLocaleTimeString()}`}
                          </p>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => updateContainerStatus(container.id, 'missing')}
                          disabled={isUpdating}
                          className="text-destructive hover:text-red-700 hover:bg-red-50"
                        >
                          Flag Missing
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Arrived Containers */}
            {arrivedContainers.length > 0 && (
              <div className="bg-background rounded-lg border border-border overflow-hidden">
                <div className="px-6 py-4 bg-green-50 border-b border-green-200">
                  <div className="flex items-center gap-3">
                    <MapPin className="w-5 h-5 text-green-600" />
                    <h2 className="text-lg font-semibold text-green-900">
                      Arrived ({arrivedContainers.length})
                    </h2>
                  </div>
                </div>

                <div className="divide-y divide-gray-100">
                  {arrivedContainers.map((container) => {
                    const isUpdating = updatingContainer === container.id;

                    return (
                      <div
                        key={container.id}
                        className="flex items-center gap-4 p-4 bg-green-50/50"
                      >
                        <button
                          onClick={() => updateContainerStatus(container.id, 'pending')}
                          disabled={isUpdating}
                          className="flex-shrink-0 disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
                          aria-label={`Unmark ${container.name} as arrived`}
                        >
                          <CheckCircle2 className="w-6 h-6 text-green-600" />
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-muted-foreground">{container.name}</span>
                            <span className="text-xs px-2 py-0.5 bg-green-100 text-green-800 rounded-full">
                              Arrived
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            {container.itemCount} item{container.itemCount !== 1 ? 's' : ''}
                            {container.arrivedAt &&
                              ` · Arrived at ${new Date(container.arrivedAt).toLocaleTimeString()}`}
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
            Cancel Verification
          </Button>

          <Button variant="outline" onClick={loadReport} className="flex-1">
            <FileText className="w-4 h-4 mr-2" />
            View Report
          </Button>

          <Button
            onClick={() => setShowCompleteDialog(true)}
            disabled={state.arrivedCount === 0}
            className="flex-1"
          >
            <MapPin className="w-4 h-4 mr-2" />
            Complete Arrival
          </Button>
        </div>
      </div>

      {/* Cancel Dialog */}
      <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Arrival Verification?</DialogTitle>
            <DialogDescription>
              This will reset the arrival progress. All containers marked as arrived will be
              reverted to their previous state (in transit). This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCancelDialog(false)}>
              Continue Verification
            </Button>
            <Button variant="destructive" onClick={handleCancel}>
              Cancel Verification
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Complete Dialog */}
      <Dialog open={showCompleteDialog} onOpenChange={setShowCompleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Complete Arrival Verification?</DialogTitle>
            <DialogDescription>
              {pendingContainers.length > 0 || missingContainers.length > 0 ? (
                <>
                  {missingContainers.length > 0 && (
                    <span className="text-destructive font-medium block">
                      {missingContainers.length} container
                      {missingContainers.length !== 1 ? 's' : ''} marked as missing.
                    </span>
                  )}
                  {pendingContainers.length > 0 && (
                    <span className="text-amber-600 font-medium block">
                      {pendingContainers.length} container
                      {pendingContainers.length !== 1 ? 's' : ''} not yet verified.
                    </span>
                  )}
                  <br />
                  Are you sure you want to complete the arrival verification?
                </>
              ) : (
                'All containers have been verified as arrived. Complete the arrival verification?'
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCompleteDialog(false)}>
              Continue Verification
            </Button>
            <Button onClick={handleComplete}>Complete Arrival</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Report Dialog */}
      <Dialog open={showReportDialog} onOpenChange={setShowReportDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Arrival Report</DialogTitle>
            <DialogDescription>
              {report?.projectName} - {report?.fromLocation} → {report?.toLocation}
            </DialogDescription>
          </DialogHeader>

          {report && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div className="bg-muted p-3 rounded-lg">
                  <p className="text-muted-foreground">Loaded</p>
                  <p className="text-2xl font-bold">{report.summary.loadedCount}</p>
                </div>
                <div className="bg-green-50 p-3 rounded-lg">
                  <p className="text-muted-foreground">Arrived</p>
                  <p className="text-2xl font-bold text-green-600">{report.summary.arrivedCount}</p>
                </div>
                <div className="bg-red-50 p-3 rounded-lg">
                  <p className="text-muted-foreground">Missing</p>
                  <p className="text-2xl font-bold text-destructive">{report.summary.missingCount}</p>
                </div>
              </div>

              {report.discrepancies.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <h4 className="font-semibold text-amber-800 mb-2">
                    Discrepancies ({report.discrepancies.length})
                  </h4>
                  <ul className="text-sm text-amber-700 space-y-1">
                    {report.discrepancies.map((discrepancy, i) => (
                      <li key={i}>• {discrepancy}</li>
                    ))}
                  </ul>
                </div>
              )}

              {report.missingContainers.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <h4 className="font-semibold text-red-800 mb-2">
                    Missing Containers ({report.missingContainers.length})
                  </h4>
                  <ul className="text-sm text-red-700 space-y-1">
                    {report.missingContainers.map((name, i) => (
                      <li key={i}>• {name}</li>
                    ))}
                  </ul>
                </div>
              )}

              {report.arrivedContainers.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">Arrived Containers</h4>
                  <div className="border rounded-lg divide-y">
                    {report.arrivedContainers.map((container, i) => (
                      <div key={i} className="p-3 flex justify-between items-center text-sm">
                        <div>
                          <span className="font-medium">{container.containerName}</span>
                          <span className="text-muted-foreground ml-2">
                            ({container.itemCount} item{container.itemCount !== 1 ? 's' : ''})
                          </span>
                        </div>
                        {container.arrivedAt && (
                          <span className="text-muted-foreground">
                            {new Date(container.arrivedAt).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-xs text-muted-foreground text-center">
                Generated: {new Date(report.generatedAt).toLocaleString()}
              </p>
            </div>
          )}

          <DialogFooter>
            <Button onClick={() => setShowReportDialog(false)}>Close</Button>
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

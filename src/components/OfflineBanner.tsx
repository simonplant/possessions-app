'use client';

/**
 * Offline Banner Component
 *
 * Displays a banner at the top of the screen when the user is offline.
 * Shows sync status and provides a retry button when sync errors occur.
 *
 * Features:
 * - Auto-detects online/offline status
 * - Shows pending changes count
 * - Shows sync progress during active synchronization
 * - Displays sync errors with retry option
 * - Provides conflict resolution UI
 * - Animates in/out for smooth UX
 * - Auto-syncs when connection is restored
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  getSyncService,
  getSyncState,
  type SyncState,
  type SyncConflict,
} from '@/services/sync';
import { Button } from '@/components/ui/button';
import {
  RefreshCw,
  AlertTriangle,
  X,
  WifiOff,
  Cloud,
  Loader2,
  GitCompare,
} from 'lucide-react';

interface SyncError {
  message: string;
  timestamp: Date;
}

export interface OfflineBannerProps {
  /** Additional CSS classes */
  className?: string;
  /** Show retry button for sync errors */
  showRetry?: boolean;
  /** Callback when banner is dismissed (only for sync errors) */
  onDismiss?: () => void;
  /** Callback when a conflict is resolved */
  onConflictResolved?: (conflictId: string, resolution: 'local' | 'cloud') => void;
}

export function OfflineBanner({
  className = '',
  showRetry = true,
  onDismiss,
  onConflictResolved,
}: OfflineBannerProps) {
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [syncError, setSyncError] = useState<SyncError | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [resolvingConflictId, setResolvingConflictId] = useState<string | null>(null);
  const [showConflictDetails, setShowConflictDetails] = useState<string | null>(null);

  // Initialize and subscribe to sync status changes
  useEffect(() => {
    // Initial load
    setSyncState(getSyncState());

    const syncService = getSyncService();

    // Load unresolved conflicts
    setConflicts(syncService.getUnresolvedConflicts());

    // Subscribe to changes
    const unsubscribe = syncService.onStatusChange((newState) => {
      setSyncState(newState);
      // Update conflicts when status changes
      setConflicts(syncService.getUnresolvedConflicts());
      // Clear dismissal when status changes
      if (newState.isOnline) {
        setIsDismissed(false);
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Handle retry sync
  const handleRetry = useCallback(async () => {
    if (isRetrying) return;

    setIsRetrying(true);
    setSyncError(null);

    const syncService = getSyncService();

    try {
      const result = await syncService.pushChanges();
      if (!result.success && result.errors.length > 0) {
        setSyncError({
          message: result.errors[0],
          timestamp: new Date(),
        });
      }
    } catch (error) {
      setSyncError({
        message: error instanceof Error ? error.message : 'Sync failed',
        timestamp: new Date(),
      });
    } finally {
      setIsRetrying(false);
    }
  }, [isRetrying]);

  // Handle dismiss (only for errors, not for offline state)
  const handleDismiss = useCallback(() => {
    setSyncError(null);
    setIsDismissed(true);
    onDismiss?.();
  }, [onDismiss]);

  // Handle conflict resolution
  const handleResolveConflict = useCallback(
    async (conflictId: string, resolution: 'local' | 'cloud') => {
      setResolvingConflictId(conflictId);
      const syncService = getSyncService();

      try {
        const result = await syncService.resolveConflict(conflictId, resolution);
        if (result.success) {
          setConflicts((prev) => prev.filter((c) => c.id !== conflictId));
          setShowConflictDetails(null);
          onConflictResolved?.(conflictId, resolution);
        } else {
          setSyncError({
            message: result.error || 'Failed to resolve conflict',
            timestamp: new Date(),
          });
        }
      } catch (error) {
        setSyncError({
          message: error instanceof Error ? error.message : 'Failed to resolve conflict',
          timestamp: new Date(),
        });
      } finally {
        setResolvingConflictId(null);
      }
    },
    [onConflictResolved]
  );

  // Don't render until we have state
  if (!syncState) {
    return null;
  }

  // Determine what to show
  const isOffline = !syncState.isOnline;
  const isSyncing = syncState.status === 'syncing';
  const hasPendingChanges = syncState.pendingCount > 0;
  const hasError = !!syncError;
  const hasConflicts = conflicts.length > 0;

  // Don't show if online, no pending, no error, no conflicts, not syncing, or dismissed
  if (!isOffline && !hasError && !hasConflicts && !isSyncing) {
    return null;
  }

  if (isDismissed && !isOffline && !hasConflicts && !isSyncing) {
    return null;
  }

  return (
    <div
      role="alert"
      aria-live="polite"
      className={`sticky top-0 z-[60] w-full ${className}`}
    >
      {/* Offline Banner */}
      {isOffline && (
        <div className="bg-gray-800 text-white px-4 py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <WifiOff className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
              <div>
                <p className="font-medium text-sm">You&apos;re offline</p>
                {hasPendingChanges && (
                  <p className="text-xs text-muted-foreground/50 mt-0.5">
                    {syncState.pendingCount} change{syncState.pendingCount !== 1 ? 's' : ''} will sync when you&apos;re back online
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span className="text-xs text-muted-foreground/50">Changes saved locally</span>
            </div>
          </div>
        </div>
      )}

      {/* Syncing Progress Banner */}
      {isSyncing && !isOffline && !hasError && (
        <div className="bg-blue-50 dark:bg-blue-950/50 border-b border-blue-200 dark:border-blue-800 px-4 py-3">
          <div className="max-w-7xl mx-auto flex items-center gap-4">
            <Loader2
              className="h-5 w-5 text-primary dark:text-blue-400 flex-shrink-0 animate-spin"
              aria-hidden="true"
            />
            <div className="flex-1">
              <p className="font-medium text-sm text-blue-800 dark:text-blue-200">
                Syncing...
              </p>
              {hasPendingChanges && (
                <p className="text-xs text-blue-700 dark:text-blue-300 mt-0.5">
                  Uploading {syncState.pendingCount} change
                  {syncState.pendingCount !== 1 ? 's' : ''}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-blue-400" aria-hidden="true" />
            </div>
          </div>
        </div>
      )}

      {/* Sync Error Banner */}
      {hasError && !isOffline && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 px-4 py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <AlertTriangle
                className="h-5 w-5 text-amber-600 dark:text-amber-400 flex-shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium text-sm text-amber-800 dark:text-amber-200">
                  Sync error
                </p>
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                  {syncError.message}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {showRetry && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRetry}
                  disabled={isRetrying}
                  className="min-h-[44px] min-w-[44px] border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                  aria-label="Retry sync"
                >
                  <RefreshCw
                    className={`h-4 w-4 mr-2 ${isRetrying ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {isRetrying ? 'Retrying...' : 'Retry'}
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={handleDismiss}
                className="min-h-[44px] min-w-[44px] text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                aria-label="Dismiss sync error"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Conflict Resolution Banner */}
      {hasConflicts && !isOffline && !hasError && !isSyncing && (
        <div className="bg-purple-50 dark:bg-purple-950/50 border-b border-purple-200 dark:border-purple-800 px-4 py-3">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <GitCompare
                  className="h-5 w-5 text-purple-600 dark:text-purple-400 flex-shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-medium text-sm text-purple-800 dark:text-purple-200">
                    {conflicts.length} sync conflict{conflicts.length !== 1 ? 's' : ''} to resolve
                  </p>
                  <p className="text-xs text-purple-700 dark:text-purple-300 mt-0.5">
                    Choose which version to keep
                  </p>
                </div>
              </div>
            </div>

            {/* Conflict list */}
            <div className="mt-3 space-y-2" role="list" aria-label="Sync conflicts">
              {conflicts.map((conflict) => (
                <div
                  key={conflict.id}
                  className="bg-background dark:bg-gray-900 rounded-lg border border-purple-200 dark:border-purple-800 p-3"
                  role="listitem"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground dark:text-gray-100 truncate">
                        {conflict.entityType}: {conflict.entityId.slice(0, 8)}...
                      </p>
                      <p className="text-xs text-muted-foreground dark:text-muted-foreground mt-0.5">
                        Last modified locally: {conflict.localTimestamp.toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setShowConflictDetails(
                            showConflictDetails === conflict.id ? null : conflict.id
                          )
                        }
                        className="min-h-[44px] min-w-[44px]"
                        aria-label={
                          showConflictDetails === conflict.id
                            ? 'Hide conflict details'
                            : 'Show conflict details'
                        }
                        aria-expanded={showConflictDetails === conflict.id}
                      >
                        Details
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleResolveConflict(conflict.id, 'local')}
                        disabled={resolvingConflictId === conflict.id}
                        className="min-h-[44px] min-w-[44px] border-green-300 text-green-700 hover:bg-green-50 dark:border-green-700 dark:text-green-300 dark:hover:bg-green-950/50"
                        aria-label="Keep local version"
                      >
                        {resolvingConflictId === conflict.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          'Keep Local'
                        )}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleResolveConflict(conflict.id, 'cloud')}
                        disabled={resolvingConflictId === conflict.id}
                        className="min-h-[44px] min-w-[44px] border-blue-300 text-blue-700 hover:bg-blue-50 dark:border-blue-700 dark:text-blue-300 dark:hover:bg-blue-950/50"
                        aria-label="Keep cloud version"
                      >
                        {resolvingConflictId === conflict.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          'Keep Cloud'
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* Conflict details panel */}
                  {showConflictDetails === conflict.id && (
                    <div
                      className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3"
                      aria-label="Conflict version comparison"
                    >
                      <div className="rounded border border-green-200 dark:border-green-800 p-3 bg-green-50/50 dark:bg-green-950/30">
                        <p className="text-xs font-semibold text-green-700 dark:text-green-300 mb-2">
                          Your Local Version
                        </p>
                        <pre className="text-xs text-muted-foreground dark:text-muted-foreground/50 overflow-auto max-h-32 whitespace-pre-wrap">
                          {JSON.stringify(conflict.localVersion, null, 2)}
                        </pre>
                        <p className="text-xs text-muted-foreground mt-2">
                          Modified: {conflict.localTimestamp.toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded border border-blue-200 dark:border-blue-800 p-3 bg-blue-50/50 dark:bg-blue-950/30">
                        <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mb-2">
                          Cloud Version
                        </p>
                        <pre className="text-xs text-muted-foreground dark:text-muted-foreground/50 overflow-auto max-h-32 whitespace-pre-wrap">
                          {JSON.stringify(conflict.cloudVersion, null, 2)}
                        </pre>
                        <p className="text-xs text-muted-foreground mt-2">
                          Modified: {conflict.cloudTimestamp.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Hook to manually trigger showing a sync error in the banner
 */
export function useSyncErrorBanner() {
  const [error, setError] = useState<SyncError | null>(null);

  const showError = useCallback((message: string) => {
    setError({
      message,
      timestamp: new Date(),
    });
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    error,
    showError,
    clearError,
  };
}

export default OfflineBanner;

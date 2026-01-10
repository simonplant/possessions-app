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
 * - Displays sync errors with retry option
 * - Animates in/out for smooth UX
 * - Auto-syncs when connection is restored
 */

import React, { useEffect, useState, useCallback } from 'react';
import { getSyncService, getSyncState, type SyncState } from '@/services/sync';
import { Button } from '@/components/ui/button';
import { RefreshCw, AlertTriangle, X, WifiOff, Cloud } from 'lucide-react';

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
}

export function OfflineBanner({
  className = '',
  showRetry = true,
  onDismiss,
}: OfflineBannerProps) {
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [syncError, setSyncError] = useState<SyncError | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  // Initialize and subscribe to sync status changes
  useEffect(() => {
    // Initial load
    setSyncState(getSyncState());

    const syncService = getSyncService();

    // Subscribe to changes
    const unsubscribe = syncService.onStatusChange((newState) => {
      setSyncState(newState);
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

  // Don't render until we have state
  if (!syncState) {
    return null;
  }

  // Determine what to show
  const isOffline = !syncState.isOnline;
  const hasPendingChanges = syncState.pendingCount > 0;
  const hasError = !!syncError;

  // Don't show if online, no pending, no error, or dismissed
  if (!isOffline && !hasError) {
    return null;
  }

  if (isDismissed && !isOffline) {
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
                  <p className="text-xs text-gray-300 mt-0.5">
                    {syncState.pendingCount} change{syncState.pendingCount !== 1 ? 's' : ''} will sync when you&apos;re back online
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-gray-400" aria-hidden="true" />
              <span className="text-xs text-gray-300">Changes saved locally</span>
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

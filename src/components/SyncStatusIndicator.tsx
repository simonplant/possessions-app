'use client';

/**
 * Sync Status Indicator
 *
 * Shows the current sync status with visual feedback:
 * - synced: Green checkmark, "Synced"
 * - syncing: Blue spinner, "Syncing..."
 * - pending: Yellow dot, "X pending"
 * - offline: Gray cloud-off, "Offline"
 *
 * Clicking opens a detailed sync status panel.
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Check,
  Cloud,
  CloudOff,
  Loader2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

interface SyncStatusIndicatorProps {
  /** Show as compact badge (default) or expanded */
  variant?: 'compact' | 'expanded';
  /** Additional CSS classes */
  className?: string;
  /** User ID for pull operations */
  userId?: string;
}

/**
 * Get icon and color for sync status
 */
function getStatusDisplay(status: SyncState['status']): {
  icon: React.ReactNode;
  label: string;
  color: string;
  bgColor: string;
} {
  switch (status) {
    case 'synced':
      return {
        icon: <Check className="h-4 w-4" />,
        label: 'Synced',
        color: 'text-green-600 dark:text-green-400',
        bgColor: 'bg-green-100 dark:bg-green-900/30',
      };
    case 'syncing':
      return {
        icon: <Loader2 className="h-4 w-4 animate-spin" />,
        label: 'Syncing',
        color: 'text-blue-600 dark:text-blue-400',
        bgColor: 'bg-blue-100 dark:bg-blue-900/30',
      };
    case 'pending':
      return {
        icon: <Cloud className="h-4 w-4" />,
        label: 'Pending',
        color: 'text-yellow-600 dark:text-yellow-400',
        bgColor: 'bg-yellow-100 dark:bg-yellow-900/30',
      };
    case 'offline':
      return {
        icon: <CloudOff className="h-4 w-4" />,
        label: 'Offline',
        color: 'text-gray-500 dark:text-gray-400',
        bgColor: 'bg-gray-100 dark:bg-gray-800',
      };
  }
}

/**
 * Format time ago for last synced
 */
function formatTimeAgo(date: Date | null): string {
  if (!date) return 'Never';

  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function SyncStatusIndicator({
  variant = 'compact',
  className = '',
  userId,
}: SyncStatusIndicatorProps) {
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Initialize and subscribe to sync status changes
  useEffect(() => {
    // Initial load
    setSyncState(getSyncState());

    const syncService = getSyncService();
    setConflicts(syncService.getUnresolvedConflicts());

    // Subscribe to changes
    const unsubscribe = syncService.onStatusChange((newState) => {
      setSyncState(newState);
      setConflicts(syncService.getUnresolvedConflicts());
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Manual sync trigger
  const handleManualSync = useCallback(async () => {
    if (isSyncing || !syncState?.isOnline) return;

    setIsSyncing(true);
    const syncService = getSyncService();

    try {
      // Push local changes
      await syncService.pushChanges();

      // Pull remote changes if userId provided
      if (userId) {
        await syncService.pullChanges(userId);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, syncState?.isOnline, userId]);

  // Resolve conflict
  const handleResolveConflict = useCallback(
    async (conflictId: string, resolution: 'local' | 'cloud') => {
      const syncService = getSyncService();
      await syncService.resolveConflict(conflictId, resolution);
      setConflicts(syncService.getUnresolvedConflicts());
    },
    []
  );

  // Don't render until we have state
  if (!syncState) {
    return null;
  }

  const display = getStatusDisplay(syncState.status);
  const hasConflicts = conflicts.length > 0;

  // Compact variant - just the badge
  if (variant === 'compact') {
    return (
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={`h-8 px-2 gap-1.5 ${display.color} ${className}`}
            aria-label={`Sync status: ${display.label}${syncState.pendingCount > 0 ? `, ${syncState.pendingCount} pending` : ''}`}
          >
            {display.icon}
            <span className="text-xs font-medium">
              {syncState.pendingCount > 0 ? `${syncState.pendingCount} pending` : display.label}
            </span>
            {hasConflicts && (
              <span className="ml-1 h-2 w-2 rounded-full bg-red-500" aria-label="Has conflicts" />
            )}
          </Button>
        </SheetTrigger>
        <SheetContent>
          <SyncStatusPanel
            syncState={syncState}
            conflicts={conflicts}
            onManualSync={handleManualSync}
            onResolveConflict={handleResolveConflict}
            isSyncing={isSyncing}
          />
        </SheetContent>
      </Sheet>
    );
  }

  // Expanded variant - full card
  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Cloud className="h-4 w-4" />
          Sync Status
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-full ${display.bgColor}`}>{display.icon}</div>
            <div>
              <p className={`text-sm font-medium ${display.color}`}>
                {display.label}
                {syncState.pendingCount > 0 && ` (${syncState.pendingCount})`}
              </p>
              <p className="text-xs text-muted-foreground">
                Last synced: {formatTimeAgo(syncState.lastSyncedAt)}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleManualSync}
            disabled={isSyncing || !syncState.isOnline}
            className="h-8"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${isSyncing ? 'animate-spin' : ''}`} />
            Sync
          </Button>
        </div>
        {hasConflicts && (
          <div className="mt-3 p-2 rounded bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <AlertCircle className="h-4 w-4" />
              <span className="text-sm font-medium">
                {conflicts.length} conflict{conflicts.length !== 1 ? 's' : ''} need resolution
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Detailed sync status panel (shown in sheet)
 */
function SyncStatusPanel({
  syncState,
  conflicts,
  onManualSync,
  onResolveConflict,
  isSyncing,
}: {
  syncState: SyncState;
  conflicts: SyncConflict[];
  onManualSync: () => void;
  onResolveConflict: (id: string, resolution: 'local' | 'cloud') => void;
  isSyncing: boolean;
}) {
  const display = getStatusDisplay(syncState.status);

  return (
    <>
      <SheetHeader>
        <SheetTitle>Sync Status</SheetTitle>
        <SheetDescription>
          Manage synchronization between your device and the cloud.
        </SheetDescription>
      </SheetHeader>

      <div className="mt-6 space-y-6">
        {/* Current Status */}
        <div className="flex items-center justify-between p-4 rounded-lg border">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-full ${display.bgColor}`}>{display.icon}</div>
            <div>
              <p className={`font-medium ${display.color}`}>{display.label}</p>
              <p className="text-sm text-muted-foreground">
                {syncState.isOnline ? 'Connected to internet' : 'No internet connection'}
              </p>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4">
          <div className="p-3 rounded-lg bg-muted/50">
            <p className="text-2xl font-bold">{syncState.pendingCount}</p>
            <p className="text-sm text-muted-foreground">Pending changes</p>
          </div>
          <div className="p-3 rounded-lg bg-muted/50">
            <p className="text-2xl font-bold">{formatTimeAgo(syncState.lastSyncedAt)}</p>
            <p className="text-sm text-muted-foreground">Last synced</p>
          </div>
        </div>

        {/* Manual Sync Button */}
        <Button
          onClick={onManualSync}
          disabled={isSyncing || !syncState.isOnline}
          className="w-full min-h-[44px]"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? 'Syncing...' : 'Sync Now'}
        </Button>

        {/* Conflicts Section */}
        {conflicts.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-medium flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-red-500" />
              Conflicts ({conflicts.length})
            </h3>
            <p className="text-sm text-muted-foreground">
              These items have been modified both locally and in the cloud. Choose which version to
              keep.
            </p>
            <div className="space-y-2">
              {conflicts.map((conflict) => (
                <ConflictCard
                  key={conflict.id}
                  conflict={conflict}
                  onResolve={onResolveConflict}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/**
 * Individual conflict card with resolution options
 */
function ConflictCard({
  conflict,
  onResolve,
}: {
  conflict: SyncConflict;
  onResolve: (id: string, resolution: 'local' | 'cloud') => void;
}) {
  const localName =
    (conflict.localVersion.name as string) || conflict.entityId.slice(0, 8);
  const cloudName =
    (conflict.cloudVersion.name as string) || conflict.entityId.slice(0, 8);

  return (
    <div className="p-3 rounded-lg border border-red-200 dark:border-red-800 bg-red-50/50 dark:bg-red-900/10">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium text-sm">
            {conflict.entityType}: {localName}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Local: {formatTimeAgo(conflict.localTimestamp)} | Cloud:{' '}
            {formatTimeAgo(conflict.cloudTimestamp)}
          </p>
        </div>
      </div>

      {/* Show version details */}
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="p-2 rounded bg-white dark:bg-gray-900 border">
          <p className="font-medium mb-1">Local Version</p>
          <p className="text-muted-foreground truncate">{localName}</p>
        </div>
        <div className="p-2 rounded bg-white dark:bg-gray-900 border">
          <p className="font-medium mb-1">Cloud Version</p>
          <p className="text-muted-foreground truncate">{cloudName}</p>
        </div>
      </div>

      {/* Resolution buttons */}
      <div className="mt-3 flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onResolve(conflict.id, 'local')}
          className="flex-1 min-h-[44px]"
        >
          Keep Local
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onResolve(conflict.id, 'cloud')}
          className="flex-1 min-h-[44px]"
        >
          Keep Cloud
        </Button>
      </div>
    </div>
  );
}

export default SyncStatusIndicator;

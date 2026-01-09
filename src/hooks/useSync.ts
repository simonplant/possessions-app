/**
 * useSync Hook
 *
 * React hook for integrating with the sync service.
 * Provides easy access to sync state, operations, and status updates.
 */

import { useEffect, useState, useCallback } from 'react';
import {
  getSyncService,
  getSyncState,
  type SyncState,
  type SyncEntityType,
  type SyncConflict,
} from '@/services/sync';

export interface UseSyncOptions {
  /** User ID for pull operations */
  userId?: string;
  /** Auto-sync on mount */
  autoSync?: boolean;
  /** Sync interval in ms (0 to disable) */
  syncInterval?: number;
}

export interface UseSyncReturn {
  /** Current sync state */
  state: SyncState;
  /** Unresolved conflicts */
  conflicts: SyncConflict[];
  /** Is currently syncing */
  isSyncing: boolean;
  /** Push local changes to cloud */
  pushChanges: () => Promise<{ success: boolean; errors: string[] }>;
  /** Pull changes from cloud */
  pullChanges: () => Promise<{ success: boolean; updated: number; errors: string[] }>;
  /** Track a local change */
  trackChange: (
    entityType: SyncEntityType,
    entityId: string,
    operation: 'create' | 'update' | 'delete',
    data: Record<string, unknown>
  ) => void;
  /** Resolve a conflict */
  resolveConflict: (
    conflictId: string,
    resolution: 'local' | 'cloud'
  ) => Promise<{ success: boolean; error?: string }>;
  /** Trigger a full sync (push + pull) */
  sync: () => Promise<void>;
}

/**
 * Hook for sync operations
 */
export function useSync(options: UseSyncOptions = {}): UseSyncReturn {
  const { userId, autoSync = false, syncInterval = 0 } = options;

  const [state, setState] = useState<SyncState>(() => getSyncState());
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Subscribe to sync state changes
  useEffect(() => {
    const syncService = getSyncService();
    setConflicts(syncService.getUnresolvedConflicts());

    const unsubscribe = syncService.onStatusChange((newState) => {
      setState(newState);
      setConflicts(syncService.getUnresolvedConflicts());
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Push changes
  const pushChanges = useCallback(async () => {
    setIsSyncing(true);
    try {
      const syncService = getSyncService();
      return await syncService.pushChanges();
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // Pull changes
  const pullChanges = useCallback(async () => {
    if (!userId) {
      return { success: false, updated: 0, errors: ['No user ID provided'] };
    }
    setIsSyncing(true);
    try {
      const syncService = getSyncService();
      return await syncService.pullChanges(userId);
    } finally {
      setIsSyncing(false);
    }
  }, [userId]);

  // Track a change
  const trackChange = useCallback(
    (
      entityType: SyncEntityType,
      entityId: string,
      operation: 'create' | 'update' | 'delete',
      data: Record<string, unknown>
    ) => {
      const syncService = getSyncService();
      syncService.trackChange(entityType, entityId, operation, data);
    },
    []
  );

  // Resolve conflict
  const resolveConflict = useCallback(
    async (conflictId: string, resolution: 'local' | 'cloud') => {
      const syncService = getSyncService();
      return await syncService.resolveConflict(conflictId, resolution);
    },
    []
  );

  // Full sync (push + pull)
  const sync = useCallback(async () => {
    setIsSyncing(true);
    try {
      const syncService = getSyncService();
      await syncService.pushChanges();
      if (userId) {
        await syncService.pullChanges(userId);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [userId]);

  // Auto-sync on mount
  useEffect(() => {
    if (autoSync && state.isOnline) {
      sync();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSync]);

  // Periodic sync
  useEffect(() => {
    if (syncInterval <= 0) return;

    const intervalId = setInterval(() => {
      if (state.isOnline && !isSyncing) {
        sync();
      }
    }, syncInterval);

    return () => clearInterval(intervalId);
  }, [syncInterval, state.isOnline, isSyncing, sync]);

  return {
    state,
    conflicts,
    isSyncing,
    pushChanges,
    pullChanges,
    trackChange,
    resolveConflict,
    sync,
  };
}

export default useSync;

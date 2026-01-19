/**
 * Sync Service
 *
 * Handles bidirectional synchronization between local IndexedDB and cloud PostgreSQL.
 * Implements:
 * - Queue management for pending changes
 * - Last-write-wins conflict resolution with timestamp comparison
 * - Network status awareness
 * - Sync status tracking (synced, syncing, pending, offline)
 */

import {
  getLocalDB,
  generateLocalId,
  type LocalItem,
  type LocalProperty,
  type LocalLocation,
  type LocalContainer,
  type LocalItemHistory,
} from '@/lib/local-db';
import { logWarning } from '@/lib/error-logger';
import { getPerformanceMonitoringService } from '@/services/performance-monitoring';

// Sync status types
export type SyncStatus = 'synced' | 'syncing' | 'pending' | 'offline';

export type SyncEntityType = 'item' | 'property' | 'location' | 'container' | 'itemHistory';

export interface SyncQueueEntry {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: 'create' | 'update' | 'delete';
  data: Record<string, unknown>;
  timestamp: Date;
  retryCount: number;
  lastError?: string;
}

export interface SyncConflict {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  localVersion: Record<string, unknown>;
  cloudVersion: Record<string, unknown>;
  localTimestamp: Date;
  cloudTimestamp: Date;
  resolvedAt?: Date;
  resolution?: 'local' | 'cloud';
}

export interface SyncState {
  status: SyncStatus;
  lastSyncedAt: Date | null;
  pendingCount: number;
  conflictCount: number;
  isOnline: boolean;
}

// Storage keys for sync state
const SYNC_QUEUE_KEY = 'possessions_sync_queue';
const SYNC_STATE_KEY = 'possessions_sync_state';
const SYNC_CONFLICTS_KEY = 'possessions_sync_conflicts';

/**
 * Get the current sync queue from localStorage
 */
export function getSyncQueue(): SyncQueueEntry[] {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem(SYNC_QUEUE_KEY);
  if (!stored) return [];
  try {
    const queue = JSON.parse(stored);
    return queue.map((entry: SyncQueueEntry) => ({
      ...entry,
      timestamp: new Date(entry.timestamp),
    }));
  } catch {
    return [];
  }
}

/**
 * Save the sync queue to localStorage
 */
export function saveSyncQueue(queue: SyncQueueEntry[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
}

/**
 * Add an entry to the sync queue
 */
export function addToSyncQueue(
  entityType: SyncEntityType,
  entityId: string,
  operation: 'create' | 'update' | 'delete',
  data: Record<string, unknown>
): SyncQueueEntry {
  const queue = getSyncQueue();
  const entry: SyncQueueEntry = {
    id: generateLocalId(),
    entityType,
    entityId,
    operation,
    data,
    timestamp: new Date(),
    retryCount: 0,
  };

  // Check if there's an existing entry for this entity
  const existingIndex = queue.findIndex(
    (e) => e.entityType === entityType && e.entityId === entityId
  );

  if (existingIndex >= 0) {
    // Merge with existing entry (keep latest operation)
    if (operation === 'delete') {
      // Delete supersedes create/update
      queue[existingIndex] = entry;
    } else if (queue[existingIndex].operation === 'create' && operation === 'update') {
      // Keep as create with updated data
      queue[existingIndex] = {
        ...queue[existingIndex],
        data,
        timestamp: new Date(),
      };
    } else {
      // Replace with new entry
      queue[existingIndex] = entry;
    }
  } else {
    queue.push(entry);
  }

  saveSyncQueue(queue);
  updateSyncState({ pendingCount: queue.length });
  return entry;
}

/**
 * Remove an entry from the sync queue
 */
export function deleteFromSyncQueue(entryId: string): void {
  const queue = getSyncQueue();
  const filtered = queue.filter((e) => e.id !== entryId);
  saveSyncQueue(filtered);
  updateSyncState({ pendingCount: filtered.length });
}

/**
 * Get the current sync state
 */
export function getSyncState(): SyncState {
  if (typeof window === 'undefined') {
    return {
      status: 'offline',
      lastSyncedAt: null,
      pendingCount: 0,
      conflictCount: 0,
      isOnline: false,
    };
  }

  const stored = localStorage.getItem(SYNC_STATE_KEY);
  const queue = getSyncQueue();
  const conflicts = getSyncConflicts();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : false;

  let state: SyncState = {
    status: 'offline',
    lastSyncedAt: null,
    pendingCount: queue.length,
    conflictCount: conflicts.filter((c) => !c.resolvedAt).length,
    isOnline,
  };

  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      state = {
        ...state,
        status: parsed.status || 'offline',
        lastSyncedAt: parsed.lastSyncedAt ? new Date(parsed.lastSyncedAt) : null,
      };
    } catch {
      // Use defaults
    }
  }

  // Derive status from state
  if (!isOnline) {
    state.status = 'offline';
  } else if (state.status === 'syncing') {
    // Keep syncing status
  } else if (queue.length > 0) {
    state.status = 'pending';
  } else {
    state.status = 'synced';
  }

  return state;
}

/**
 * Update the sync state
 */
export function updateSyncState(updates: Partial<SyncState>): void {
  if (typeof window === 'undefined') return;
  const current = getSyncState();
  const updated = { ...current, ...updates };
  localStorage.setItem(
    SYNC_STATE_KEY,
    JSON.stringify({
      status: updated.status,
      lastSyncedAt: updated.lastSyncedAt?.toISOString() || null,
    })
  );
}

/**
 * Get sync conflicts
 */
export function getSyncConflicts(): SyncConflict[] {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem(SYNC_CONFLICTS_KEY);
  if (!stored) return [];
  try {
    return JSON.parse(stored).map((c: SyncConflict) => ({
      ...c,
      localTimestamp: new Date(c.localTimestamp),
      cloudTimestamp: new Date(c.cloudTimestamp),
      resolvedAt: c.resolvedAt ? new Date(c.resolvedAt) : undefined,
    }));
  } catch {
    return [];
  }
}

/**
 * Save sync conflicts
 */
export function saveSyncConflicts(conflicts: SyncConflict[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SYNC_CONFLICTS_KEY, JSON.stringify(conflicts));
  updateSyncState({ conflictCount: conflicts.filter((c) => !c.resolvedAt).length });
}

/**
 * Add a sync conflict
 */
export function addSyncConflict(conflict: Omit<SyncConflict, 'id'>): SyncConflict {
  const conflicts = getSyncConflicts();
  const newConflict: SyncConflict = {
    id: generateLocalId(),
    ...conflict,
  };
  conflicts.push(newConflict);
  saveSyncConflicts(conflicts);
  return newConflict;
}

/**
 * Resolve a sync conflict
 */
export function resolveSyncConflict(
  conflictId: string,
  resolution: 'local' | 'cloud'
): SyncConflict | null {
  const conflicts = getSyncConflicts();
  const index = conflicts.findIndex((c) => c.id === conflictId);
  if (index < 0) return null;

  conflicts[index] = {
    ...conflicts[index],
    resolvedAt: new Date(),
    resolution,
  };
  saveSyncConflicts(conflicts);
  return conflicts[index];
}

/**
 * Sync Service Class
 */
export class SyncService {
  private syncInProgress = false;
  private onStatusChangeCallbacks: Array<(state: SyncState) => void> = [];

  constructor() {
    // Set up network status listeners
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.handleNetworkChange(true));
      window.addEventListener('offline', () => this.handleNetworkChange(false));
    }
  }

  /**
   * Subscribe to sync status changes
   */
  onStatusChange(callback: (state: SyncState) => void): () => void {
    this.onStatusChangeCallbacks.push(callback);
    return () => {
      this.onStatusChangeCallbacks = this.onStatusChangeCallbacks.filter((cb) => cb !== callback);
    };
  }

  /**
   * Notify subscribers of status change
   */
  private notifyStatusChange(): void {
    const state = getSyncState();
    this.onStatusChangeCallbacks.forEach((cb) => cb(state));
  }

  /**
   * Handle network status change
   */
  private handleNetworkChange(isOnline: boolean): void {
    const state = getSyncState();
    if (isOnline && !state.isOnline && state.pendingCount > 0) {
      // Network came back online with pending changes
      this.pushChanges();
    }
    this.notifyStatusChange();
  }

  /**
   * Get current sync status
   */
  getStatus(): SyncState {
    return getSyncState();
  }

  /**
   * Track a local change for sync
   */
  trackChange(
    entityType: SyncEntityType,
    entityId: string,
    operation: 'create' | 'update' | 'delete',
    data: Record<string, unknown>
  ): void {
    addToSyncQueue(entityType, entityId, operation, data);
    this.notifyStatusChange();

    // Attempt to sync if online
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      this.pushChanges();
    }
  }

  /**
   * Push local changes to cloud
   */
  async pushChanges(): Promise<{ success: boolean; errors: string[] }> {
    if (this.syncInProgress) {
      return { success: false, errors: ['Sync already in progress'] };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { success: false, errors: ['No network connection'] };
    }

    this.syncInProgress = true;
    updateSyncState({ status: 'syncing' });
    this.notifyStatusChange();

    const queue = getSyncQueue();
    const errors: string[] = [];
    const processedIds: string[] = [];

    for (const entry of queue) {
      try {
        await this.pushSingleChange(entry);
        processedIds.push(entry.id);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        errors.push(`${entry.entityType}/${entry.entityId}: ${errorMessage}`);

        // Update retry count
        const currentQueue = getSyncQueue();
        const entryIndex = currentQueue.findIndex((e) => e.id === entry.id);
        if (entryIndex >= 0) {
          currentQueue[entryIndex].retryCount += 1;
          currentQueue[entryIndex].lastError = errorMessage;
          saveSyncQueue(currentQueue);
        }
      }
    }

    // Remove successfully processed entries
    processedIds.forEach((id) => deleteFromSyncQueue(id));

    this.syncInProgress = false;
    const newState = getSyncState();
    updateSyncState({
      status: newState.pendingCount > 0 ? 'pending' : 'synced',
      lastSyncedAt: processedIds.length > 0 ? new Date() : newState.lastSyncedAt,
    });
    this.notifyStatusChange();

    return {
      success: errors.length === 0,
      errors,
    };
  }

  /**
   * Push a single change to the cloud
   */
  private async pushSingleChange(entry: SyncQueueEntry): Promise<void> {
    const endpoint = this.getEndpointForEntityType(entry.entityType, entry.entityId);
    const method = this.getMethodForOperation(entry.operation);

    const perfService = getPerformanceMonitoringService();
    const stopTimer = perfService.startTimer('sync_upload');

    try {
      const response = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: entry.operation !== 'delete' ? JSON.stringify(entry.data) : undefined,
      });

      stopTimer();

      if (response.status === 409) {
        // Conflict detected - fetch cloud version and create conflict record
        const cloudData = await response.json();
        addSyncConflict({
          entityType: entry.entityType,
          entityId: entry.entityId,
          localVersion: entry.data,
          cloudVersion: cloudData.cloudVersion || cloudData,
          localTimestamp: entry.timestamp,
          cloudTimestamp: new Date(cloudData.updatedAt || Date.now()),
        });
        // Don't throw - conflict is recorded for resolution
        return;
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: response.statusText }));
        throw new Error(errorData.message || `HTTP ${response.status}`);
      }
    } catch (error) {
      stopTimer();
      throw error;
    }
  }

  /**
   * Pull latest data from cloud
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async pullChanges(userId: string): Promise<{
    success: boolean;
    updated: number;
    errors: string[];
  }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { success: false, updated: 0, errors: ['No network connection'] };
    }

    updateSyncState({ status: 'syncing' });
    this.notifyStatusChange();

    const errors: string[] = [];
    let updated = 0;

    const db = getLocalDB();
    if (!db) {
      return { success: false, updated: 0, errors: ['Local database not available'] };
    }

    try {
      // Fetch all entity types from cloud
      const entityTypes: SyncEntityType[] = ['property', 'location', 'container', 'item'];

      for (const entityType of entityTypes) {
        try {
          const endpoint = this.getListEndpointForEntityType(entityType);

          const perfService = getPerformanceMonitoringService();
          const stopTimer = perfService.startTimer('sync_download');

          const response = await fetch(endpoint);

          stopTimer();

          if (!response.ok) {
            errors.push(`Failed to fetch ${entityType}s: ${response.statusText}`);
            continue;
          }

          const cloudData = await response.json();
          const items = Array.isArray(cloudData) ? cloudData : cloudData.data || [];

          for (const cloudItem of items) {
            const localItem = await this.getLocalItem(db, entityType, cloudItem.id);

            if (!localItem) {
              // New item from cloud - insert locally
              await this.insertLocalItem(db, entityType, cloudItem);
              updated++;
            } else {
              // Check for conflicts using last-write-wins
              const cloudUpdatedAt = new Date(cloudItem.updatedAt);
              // Handle different timestamp fields for different entity types
              const localUpdatedAt =
                'updatedAt' in localItem
                  ? new Date(localItem.updatedAt)
                  : 'timestamp' in localItem
                    ? new Date(localItem.timestamp)
                    : new Date(0);

              if (cloudUpdatedAt > localUpdatedAt) {
                // Cloud is newer - update local
                await this.updateLocalItem(db, entityType, cloudItem);
                updated++;
              } else if (cloudUpdatedAt < localUpdatedAt) {
                // Local is newer - this will be pushed in next sync
                // Already in queue from trackChange
              }
              // If timestamps equal, no action needed
            }
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown error';
          errors.push(`Error syncing ${entityType}s: ${message}`);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`Sync error: ${message}`);
    }

    const newState = getSyncState();
    updateSyncState({
      status: newState.pendingCount > 0 ? 'pending' : 'synced',
      lastSyncedAt: updated > 0 ? new Date() : newState.lastSyncedAt,
    });
    this.notifyStatusChange();

    return {
      success: errors.length === 0,
      updated,
      errors,
    };
  }

  /**
   * Get the API endpoint for an entity type
   */
  private getEndpointForEntityType(entityType: SyncEntityType, entityId: string): string {
    const base = '/api';
    switch (entityType) {
      case 'item':
        return `${base}/items/${entityId}`;
      case 'property':
        return `${base}/buildings/${entityId}`;
      case 'location':
        return `${base}/locations/${entityId}`;
      case 'container':
        return `${base}/containers/${entityId}`;
      case 'itemHistory':
        return `${base}/items/${entityId}/history`;
      default:
        throw new Error(`Unknown entity type: ${entityType}`);
    }
  }

  /**
   * Get the list API endpoint for an entity type
   */
  private getListEndpointForEntityType(entityType: SyncEntityType): string {
    const base = '/api';
    switch (entityType) {
      case 'item':
        return `${base}/items`;
      case 'property':
        return `${base}/buildings`;
      case 'location':
        return `${base}/locations`;
      case 'container':
        return `${base}/containers`;
      case 'itemHistory':
        return `${base}/items/history`;
      default:
        throw new Error(`Unknown entity type: ${entityType}`);
    }
  }

  /**
   * Get HTTP method for operation
   */
  private getMethodForOperation(operation: 'create' | 'update' | 'delete'): string {
    switch (operation) {
      case 'create':
        return 'POST';
      case 'update':
        return 'PUT';
      case 'delete':
        return 'DELETE';
    }
  }

  /**
   * Get local item from IndexedDB
   */
  private async getLocalItem(
    db: ReturnType<typeof getLocalDB>,
    entityType: SyncEntityType,
    id: string
  ): Promise<
    LocalItem | LocalProperty | LocalLocation | LocalContainer | LocalItemHistory | undefined
  > {
    if (!db) return undefined;
    switch (entityType) {
      case 'item':
        return db.items.get(id);
      case 'property':
        return db.properties.get(id);
      case 'location':
        return db.locations.get(id);
      case 'container':
        return db.containers.get(id);
      case 'itemHistory':
        return db.itemHistory.get(id);
      default:
        return undefined;
    }
  }

  /**
   * Insert local item into IndexedDB
   */
  private async insertLocalItem(
    db: ReturnType<typeof getLocalDB>,
    entityType: SyncEntityType,
    data: Record<string, unknown>
  ): Promise<void> {
    if (!db) return;
    const record = {
      ...data,
      createdAt: new Date(data.createdAt as string),
      updatedAt: new Date(data.updatedAt as string),
    };

    switch (entityType) {
      case 'item':
        await db.items.add(record as LocalItem);
        break;
      case 'property':
        await db.properties.add(record as LocalProperty);
        break;
      case 'location':
        await db.locations.add(record as LocalLocation);
        break;
      case 'container':
        await db.containers.add(record as LocalContainer);
        break;
      case 'itemHistory': {
        const historyRecord: LocalItemHistory = {
          id: data.id as string,
          itemId: data.itemId as string,
          eventType: data.eventType as string,
          timestamp: new Date((data.timestamp as string) || Date.now()),
          actorId: data.actorId as string | undefined,
          fromPropertyId: data.fromPropertyId as string | undefined,
          toPropertyId: data.toPropertyId as string | undefined,
          fromLocationId: data.fromLocationId as string | undefined,
          toLocationId: data.toLocationId as string | undefined,
          fromContainerId: data.fromContainerId as string | undefined,
          toContainerId: data.toContainerId as string | undefined,
          fromState: data.fromState as string | undefined,
          toState: data.toState as string | undefined,
          evidencePhotoUrl: data.evidencePhotoUrl as string | undefined,
          notes: data.notes as string | undefined,
          metadata: data.metadata as Record<string, unknown> | undefined,
        };
        await db.itemHistory.add(historyRecord);
        break;
      }
    }
  }

  /**
   * Update local item in IndexedDB
   */
  private async updateLocalItem(
    db: ReturnType<typeof getLocalDB>,
    entityType: SyncEntityType,
    data: Record<string, unknown>
  ): Promise<void> {
    if (!db) return;
    const record = {
      ...data,
      createdAt: new Date(data.createdAt as string),
      updatedAt: new Date(data.updatedAt as string),
    };

    switch (entityType) {
      case 'item':
        await db.items.put(record as LocalItem);
        break;
      case 'property':
        await db.properties.put(record as LocalProperty);
        break;
      case 'location':
        await db.locations.put(record as LocalLocation);
        break;
      case 'container':
        await db.containers.put(record as LocalContainer);
        break;
      case 'itemHistory': {
        const historyRecord: LocalItemHistory = {
          id: data.id as string,
          itemId: data.itemId as string,
          eventType: data.eventType as string,
          timestamp: new Date((data.timestamp as string) || Date.now()),
          actorId: data.actorId as string | undefined,
          fromPropertyId: data.fromPropertyId as string | undefined,
          toPropertyId: data.toPropertyId as string | undefined,
          fromLocationId: data.fromLocationId as string | undefined,
          toLocationId: data.toLocationId as string | undefined,
          fromContainerId: data.fromContainerId as string | undefined,
          toContainerId: data.toContainerId as string | undefined,
          fromState: data.fromState as string | undefined,
          toState: data.toState as string | undefined,
          evidencePhotoUrl: data.evidencePhotoUrl as string | undefined,
          notes: data.notes as string | undefined,
          metadata: data.metadata as Record<string, unknown> | undefined,
        };
        await db.itemHistory.put(historyRecord);
        break;
      }
    }
  }

  /**
   * Get unresolved conflicts for user review
   */
  getUnresolvedConflicts(): SyncConflict[] {
    return getSyncConflicts().filter((c) => !c.resolvedAt);
  }

  /**
   * Resolve a conflict by choosing local or cloud version
   */
  async resolveConflict(
    conflictId: string,
    resolution: 'local' | 'cloud'
  ): Promise<{ success: boolean; error?: string }> {
    const conflicts = getSyncConflicts();
    const conflict = conflicts.find((c) => c.id === conflictId);
    if (!conflict) {
      return { success: false, error: 'Conflict not found' };
    }

    try {
      if (resolution === 'local') {
        // Push local version to cloud
        await this.pushSingleChange({
          id: generateLocalId(),
          entityType: conflict.entityType,
          entityId: conflict.entityId,
          operation: 'update',
          data: conflict.localVersion,
          timestamp: new Date(),
          retryCount: 0,
        });
      } else {
        // Update local with cloud version
        const db = getLocalDB();
        if (db) {
          await this.updateLocalItem(db, conflict.entityType, conflict.cloudVersion);
        }
      }

      // Record the resolution on the server (creates audit trail)
      if (getSyncState().isOnline) {
        try {
          const response = await fetch('/api/sync/conflicts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              entityType: conflict.entityType,
              entityId: conflict.entityId,
              resolution,
              localVersion: conflict.localVersion,
              cloudVersion: conflict.cloudVersion,
              localTimestamp: conflict.localTimestamp.toISOString(),
              cloudTimestamp: conflict.cloudTimestamp.toISOString(),
            }),
          });

          if (!response.ok) {
            // Log but don't fail - local resolution still succeeded
            logWarning('Failed to record conflict resolution on server', {
              componentName: 'SyncService',
              userAction: 'resolveConflict',
              metadata: {
                conflictId,
                resolution,
                entityType: conflict.entityType,
                entityId: conflict.entityId,
                httpStatus: response.status,
              },
            });
          }
        } catch {
          // Log but don't fail - local resolution still succeeded
          logWarning('Failed to record conflict resolution on server', {
            componentName: 'SyncService',
            userAction: 'resolveConflict',
            metadata: {
              conflictId,
              resolution,
              entityType: conflict.entityType,
              entityId: conflict.entityId,
            },
          });
        }
      }

      resolveSyncConflict(conflictId, resolution);
      this.notifyStatusChange();
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, error: message };
    }
  }

  /**
   * Clear all sync data (for testing or reset)
   */
  clearSyncData(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(SYNC_QUEUE_KEY);
    localStorage.removeItem(SYNC_STATE_KEY);
    localStorage.removeItem(SYNC_CONFLICTS_KEY);
    this.notifyStatusChange();
  }
}

// Singleton instance
let syncServiceInstance: SyncService | null = null;

/**
 * Get the sync service instance
 */
export function getSyncService(): SyncService {
  if (!syncServiceInstance) {
    syncServiceInstance = new SyncService();
  }
  return syncServiceInstance;
}

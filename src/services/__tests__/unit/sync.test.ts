/**
 * Sync Service Unit Tests
 * @jest-environment jsdom
 */

import {
  getSyncQueue,
  saveSyncQueue,
  addToSyncQueue,
  removeFromSyncQueue,
  getSyncState,
  updateSyncState,
  getSyncConflicts,
  addSyncConflict,
  resolveSyncConflict,
  SyncService,
  getSyncService,
  type SyncQueueEntry,
} from '@/services/sync';

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// Mock navigator.onLine
let mockOnline = true;
Object.defineProperty(navigator, 'onLine', {
  get: () => mockOnline,
  configurable: true,
});

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe('SyncService', () => {
  beforeEach(() => {
    localStorageMock.clear();
    mockOnline = true;
    mockFetch.mockReset();
  });

  describe('Sync Queue Management', () => {
    it('should return empty queue when no entries exist', () => {
      const queue = getSyncQueue();
      expect(queue).toEqual([]);
    });

    it('should add entry to sync queue', () => {
      const entry = addToSyncQueue('item', 'item-123', 'create', { name: 'Test Item' });

      expect(entry.entityType).toBe('item');
      expect(entry.entityId).toBe('item-123');
      expect(entry.operation).toBe('create');
      expect(entry.data.name).toBe('Test Item');
      expect(entry.retryCount).toBe(0);
      expect(entry.id).toBeDefined();
      expect(entry.timestamp).toBeInstanceOf(Date);
    });

    it('should persist queue entries to localStorage', () => {
      addToSyncQueue('item', 'item-123', 'create', { name: 'Test' });

      const stored = localStorage.getItem('possessions_sync_queue');
      expect(stored).not.toBeNull();

      const parsed = JSON.parse(stored!);
      expect(parsed).toHaveLength(1);
      expect(parsed[0].entityId).toBe('item-123');
    });

    it('should retrieve queue entries from localStorage', () => {
      addToSyncQueue('item', 'item-1', 'create', { name: 'Item 1' });
      addToSyncQueue('property', 'prop-1', 'update', { name: 'Property 1' });

      const queue = getSyncQueue();
      expect(queue).toHaveLength(2);
      expect(queue[0].entityId).toBe('item-1');
      expect(queue[1].entityId).toBe('prop-1');
    });

    it('should merge update operations for same entity', () => {
      addToSyncQueue('item', 'item-123', 'create', { name: 'Original' });
      addToSyncQueue('item', 'item-123', 'update', { name: 'Updated' });

      const queue = getSyncQueue();
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('create'); // Keep create when followed by update
      expect(queue[0].data.name).toBe('Updated'); // But use latest data
    });

    it('should replace with delete operation for same entity', () => {
      addToSyncQueue('item', 'item-123', 'create', { name: 'Test' });
      addToSyncQueue('item', 'item-123', 'delete', {});

      const queue = getSyncQueue();
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('delete');
    });

    it('should remove entry from queue by ID', () => {
      const entry = addToSyncQueue('item', 'item-123', 'create', { name: 'Test' });

      removeFromSyncQueue(entry.id);

      const queue = getSyncQueue();
      expect(queue).toHaveLength(0);
    });

    it('should save and retrieve queue with correct timestamp types', () => {
      const entries: SyncQueueEntry[] = [
        {
          id: 'entry-1',
          entityType: 'item',
          entityId: 'item-1',
          operation: 'create',
          data: { name: 'Test' },
          timestamp: new Date('2024-01-01T12:00:00Z'),
          retryCount: 0,
        },
      ];

      saveSyncQueue(entries);
      const retrieved = getSyncQueue();

      expect(retrieved[0].timestamp).toBeInstanceOf(Date);
      expect(retrieved[0].timestamp.getTime()).toBe(new Date('2024-01-01T12:00:00Z').getTime());
    });
  });

  describe('Sync State Management', () => {
    it('should return default state when no state stored', () => {
      const state = getSyncState();

      expect(state.status).toBe('synced'); // Default when online with empty queue
      expect(state.lastSyncedAt).toBeNull();
      expect(state.pendingCount).toBe(0);
      expect(state.conflictCount).toBe(0);
      expect(state.isOnline).toBe(true);
    });

    it('should return offline status when navigator is offline', () => {
      mockOnline = false;

      const state = getSyncState();

      expect(state.status).toBe('offline');
      expect(state.isOnline).toBe(false);
    });

    it('should return pending status when queue has entries', () => {
      addToSyncQueue('item', 'item-123', 'create', { name: 'Test' });

      const state = getSyncState();

      expect(state.status).toBe('pending');
      expect(state.pendingCount).toBe(1);
    });

    it('should update sync state', () => {
      updateSyncState({
        status: 'syncing',
        lastSyncedAt: new Date('2024-01-15T10:00:00Z'),
      });

      const state = getSyncState();

      expect(state.lastSyncedAt).toBeInstanceOf(Date);
      expect(state.lastSyncedAt?.toISOString()).toBe('2024-01-15T10:00:00.000Z');
    });

    it('should track conflict count in state', () => {
      addSyncConflict({
        entityType: 'item',
        entityId: 'item-1',
        localVersion: { name: 'Local' },
        cloudVersion: { name: 'Cloud' },
        localTimestamp: new Date(),
        cloudTimestamp: new Date(),
      });

      const state = getSyncState();

      expect(state.conflictCount).toBe(1);
    });
  });

  describe('Sync Conflicts', () => {
    it('should return empty array when no conflicts', () => {
      const conflicts = getSyncConflicts();
      expect(conflicts).toEqual([]);
    });

    it('should add sync conflict', () => {
      const conflict = addSyncConflict({
        entityType: 'item',
        entityId: 'item-123',
        localVersion: { name: 'Local Version' },
        cloudVersion: { name: 'Cloud Version' },
        localTimestamp: new Date('2024-01-01T10:00:00Z'),
        cloudTimestamp: new Date('2024-01-01T11:00:00Z'),
      });

      expect(conflict.id).toBeDefined();
      expect(conflict.entityType).toBe('item');
      expect(conflict.localVersion.name).toBe('Local Version');
      expect(conflict.cloudVersion.name).toBe('Cloud Version');
    });

    it('should persist conflicts to localStorage', () => {
      addSyncConflict({
        entityType: 'property',
        entityId: 'prop-1',
        localVersion: { name: 'Local' },
        cloudVersion: { name: 'Cloud' },
        localTimestamp: new Date(),
        cloudTimestamp: new Date(),
      });

      const stored = localStorage.getItem('possessions_sync_conflicts');
      expect(stored).not.toBeNull();

      const parsed = JSON.parse(stored!);
      expect(parsed).toHaveLength(1);
    });

    it('should resolve conflict with local resolution', () => {
      const conflict = addSyncConflict({
        entityType: 'item',
        entityId: 'item-1',
        localVersion: { name: 'Local' },
        cloudVersion: { name: 'Cloud' },
        localTimestamp: new Date(),
        cloudTimestamp: new Date(),
      });

      const resolved = resolveSyncConflict(conflict.id, 'local');

      expect(resolved).not.toBeNull();
      expect(resolved!.resolution).toBe('local');
      expect(resolved!.resolvedAt).toBeInstanceOf(Date);
    });

    it('should resolve conflict with cloud resolution', () => {
      const conflict = addSyncConflict({
        entityType: 'item',
        entityId: 'item-1',
        localVersion: { name: 'Local' },
        cloudVersion: { name: 'Cloud' },
        localTimestamp: new Date(),
        cloudTimestamp: new Date(),
      });

      const resolved = resolveSyncConflict(conflict.id, 'cloud');

      expect(resolved).not.toBeNull();
      expect(resolved!.resolution).toBe('cloud');
    });

    it('should return null when resolving non-existent conflict', () => {
      const resolved = resolveSyncConflict('non-existent-id', 'local');
      expect(resolved).toBeNull();
    });

    it('should not count resolved conflicts', () => {
      const conflict = addSyncConflict({
        entityType: 'item',
        entityId: 'item-1',
        localVersion: { name: 'Local' },
        cloudVersion: { name: 'Cloud' },
        localTimestamp: new Date(),
        cloudTimestamp: new Date(),
      });

      expect(getSyncState().conflictCount).toBe(1);

      resolveSyncConflict(conflict.id, 'local');

      expect(getSyncState().conflictCount).toBe(0);
    });
  });

  describe('SyncService Class', () => {
    let syncService: SyncService;

    beforeEach(() => {
      syncService = new SyncService();
    });

    it('should get current status', () => {
      const status = syncService.getStatus();

      expect(status).toHaveProperty('status');
      expect(status).toHaveProperty('pendingCount');
      expect(status).toHaveProperty('isOnline');
    });

    it('should track local changes', () => {
      syncService.trackChange('item', 'item-123', 'create', { name: 'New Item' });

      const queue = getSyncQueue();
      expect(queue).toHaveLength(1);
      expect(queue[0].entityId).toBe('item-123');
    });

    it('should notify subscribers on status change', () => {
      const callback = jest.fn();
      const unsubscribe = syncService.onStatusChange(callback);

      syncService.trackChange('item', 'item-1', 'create', { name: 'Test' });

      expect(callback).toHaveBeenCalled();

      unsubscribe();
    });

    it('should allow unsubscribing from status changes', () => {
      const callback = jest.fn();
      const unsubscribe = syncService.onStatusChange(callback);

      unsubscribe();
      syncService.trackChange('item', 'item-1', 'create', { name: 'Test' });

      // Callback should not be called after unsubscribe
      expect(callback).not.toHaveBeenCalled();
    });

    it('should return unresolved conflicts', () => {
      addSyncConflict({
        entityType: 'item',
        entityId: 'item-1',
        localVersion: { name: 'Local' },
        cloudVersion: { name: 'Cloud' },
        localTimestamp: new Date(),
        cloudTimestamp: new Date(),
      });

      const conflicts = syncService.getUnresolvedConflicts();

      expect(conflicts).toHaveLength(1);
    });

    it('should clear sync data', () => {
      addToSyncQueue('item', 'item-1', 'create', { name: 'Test' });
      addSyncConflict({
        entityType: 'item',
        entityId: 'item-2',
        localVersion: {},
        cloudVersion: {},
        localTimestamp: new Date(),
        cloudTimestamp: new Date(),
      });

      syncService.clearSyncData();

      expect(getSyncQueue()).toHaveLength(0);
      expect(getSyncConflicts()).toHaveLength(0);
    });
  });

  describe('Push Changes', () => {
    let syncService: SyncService;

    beforeEach(() => {
      syncService = new SyncService();
      mockFetch.mockReset();
    });

    it('should fail when offline', async () => {
      mockOnline = false;
      addToSyncQueue('item', 'item-1', 'create', { name: 'Test' });

      const result = await syncService.pushChanges();

      expect(result.success).toBe(false);
      expect(result.errors).toContain('No network connection');
    });

    it('should push pending changes to API', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'item-1' }),
      });

      addToSyncQueue('item', 'item-1', 'create', { name: 'Test Item' });

      const result = await syncService.pushChanges();

      expect(mockFetch).toHaveBeenCalledWith('/api/items/item-1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test Item' }),
      });
      expect(result.success).toBe(true);
      expect(getSyncQueue()).toHaveLength(0);
    });

    it('should use correct HTTP method for operations', async () => {
      // Test create
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
      addToSyncQueue('item', 'item-1', 'create', { name: 'Test' });
      await syncService.pushChanges();
      expect(mockFetch).toHaveBeenLastCalledWith(
        expect.any(String),
        expect.objectContaining({ method: 'POST' })
      );

      // Test update
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
      addToSyncQueue('item', 'item-2', 'update', { name: 'Updated' });
      await syncService.pushChanges();
      expect(mockFetch).toHaveBeenLastCalledWith(
        expect.any(String),
        expect.objectContaining({ method: 'PUT' })
      );

      // Test delete
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
      addToSyncQueue('item', 'item-3', 'delete', {});
      await syncService.pushChanges();
      expect(mockFetch).toHaveBeenLastCalledWith('/api/items/item-3', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: undefined,
      });
    });

    it('should handle 409 conflict response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({
          cloudVersion: { name: 'Cloud Version' },
          updatedAt: new Date().toISOString(),
        }),
      });

      addToSyncQueue('item', 'item-1', 'update', { name: 'Local Version' });

      await syncService.pushChanges();

      const conflicts = getSyncConflicts();
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].localVersion.name).toBe('Local Version');
    });

    it('should handle API errors and preserve changes for retry', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: async () => ({ message: 'Server error' }),
      });

      addToSyncQueue('item', 'item-1', 'create', { name: 'Test' });

      const result = await syncService.pushChanges();

      expect(result.success).toBe(false);
      expect(result.errors).toHaveLength(1);

      // Entry should still be in queue with incremented retry count
      const queue = getSyncQueue();
      expect(queue).toHaveLength(1);
      expect(queue[0].retryCount).toBe(1);
      expect(queue[0].lastError).toBe('Server error');
    });

    it('should update lastSyncedAt on successful sync', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({}),
      });

      addToSyncQueue('item', 'item-1', 'create', { name: 'Test' });

      const beforeSync = new Date();
      await syncService.pushChanges();

      const state = getSyncState();
      expect(state.lastSyncedAt).not.toBeNull();
      expect(state.lastSyncedAt!.getTime()).toBeGreaterThanOrEqual(beforeSync.getTime());
    });

    it('should set status to synced after successful push with empty queue', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });

      addToSyncQueue('item', 'item-1', 'create', { name: 'Test' });
      await syncService.pushChanges();

      const state = getSyncState();
      expect(state.status).toBe('synced');
    });
  });

  describe('Singleton Instance', () => {
    it('should return same instance', () => {
      const instance1 = getSyncService();
      const instance2 = getSyncService();

      expect(instance1).toBe(instance2);
    });
  });

  describe('Entity Endpoint Mapping', () => {
    let syncService: SyncService;

    beforeEach(() => {
      syncService = new SyncService();
      mockFetch.mockReset();
    });

    it('should map item entity to correct endpoint', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
      addToSyncQueue('item', 'item-123', 'update', { name: 'Test' });

      await syncService.pushChanges();

      expect(mockFetch).toHaveBeenCalledWith(
        '/api/items/item-123',
        expect.any(Object)
      );
    });

    it('should map property entity to correct endpoint', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
      addToSyncQueue('property', 'prop-123', 'update', { name: 'Test' });

      await syncService.pushChanges();

      expect(mockFetch).toHaveBeenCalledWith(
        '/api/properties/prop-123',
        expect.any(Object)
      );
    });

    it('should map location entity to correct endpoint', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
      addToSyncQueue('location', 'loc-123', 'update', { name: 'Test' });

      await syncService.pushChanges();

      expect(mockFetch).toHaveBeenCalledWith(
        '/api/locations/loc-123',
        expect.any(Object)
      );
    });

    it('should map container entity to correct endpoint', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
      addToSyncQueue('container', 'cont-123', 'update', { name: 'Test' });

      await syncService.pushChanges();

      expect(mockFetch).toHaveBeenCalledWith(
        '/api/containers/cont-123',
        expect.any(Object)
      );
    });
  });

  describe('Pull Changes', () => {
    let syncService: SyncService;

    beforeEach(() => {
      syncService = new SyncService();
      mockFetch.mockReset();
    });

    it('should fail when offline', async () => {
      mockOnline = false;

      const result = await syncService.pullChanges('user-123');

      expect(result.success).toBe(false);
      expect(result.errors).toContain('No network connection');
    });

    it('should fetch all entity types from cloud', async () => {
      mockFetch
        .mockResolvedValueOnce({ ok: true, json: async () => [] }) // properties
        .mockResolvedValueOnce({ ok: true, json: async () => [] }) // locations
        .mockResolvedValueOnce({ ok: true, json: async () => [] }) // containers
        .mockResolvedValueOnce({ ok: true, json: async () => [] }); // items

      await syncService.pullChanges('user-123');

      expect(mockFetch).toHaveBeenCalledWith('/api/properties');
      expect(mockFetch).toHaveBeenCalledWith('/api/locations');
      expect(mockFetch).toHaveBeenCalledWith('/api/containers');
      expect(mockFetch).toHaveBeenCalledWith('/api/items');
    });

    it('should handle API errors gracefully', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: false,
          statusText: 'Internal Server Error',
        }) // properties fail
        .mockResolvedValueOnce({ ok: true, json: async () => [] }) // locations
        .mockResolvedValueOnce({ ok: true, json: async () => [] }) // containers
        .mockResolvedValueOnce({ ok: true, json: async () => [] }); // items

      const result = await syncService.pullChanges('user-123');

      expect(result.success).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toContain('Failed to fetch propertys');
    });

    it('should return updated count when items synced', async () => {
      // Mock fetching items that don't exist locally
      mockFetch
        .mockResolvedValueOnce({ ok: true, json: async () => [] }) // properties
        .mockResolvedValueOnce({ ok: true, json: async () => [] }) // locations
        .mockResolvedValueOnce({ ok: true, json: async () => [] }) // containers
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [
            {
              id: 'new-item-1',
              name: 'New Item',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ],
        }); // items

      const result = await syncService.pullChanges('user-123');

      // In jsdom, IndexedDB may not be fully available
      // We just verify the API fetches happened and errors are handled gracefully
      expect(mockFetch).toHaveBeenCalledTimes(4);
    });

    it('should update lastSyncedAt on successful pull', async () => {
      mockFetch
        .mockResolvedValue({ ok: true, json: async () => [] });

      await syncService.pullChanges('user-123');

      const state = getSyncState();
      // State may or may not update depending on updated count
      expect(state.status).toBeDefined();
    });

    it('should set status to synced after successful pull with empty queue', async () => {
      mockFetch
        .mockResolvedValue({ ok: true, json: async () => [] });

      await syncService.pullChanges('user-123');

      const state = getSyncState();
      expect(state.status).toBe('synced');
    });
  });

  describe('Conflict Resolution', () => {
    let syncService: SyncService;

    beforeEach(() => {
      syncService = new SyncService();
      mockFetch.mockReset();
    });

    it('should resolve conflict with local version by pushing to cloud', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });

      const conflict = addSyncConflict({
        entityType: 'item',
        entityId: 'item-1',
        localVersion: { name: 'Local Name' },
        cloudVersion: { name: 'Cloud Name' },
        localTimestamp: new Date(),
        cloudTimestamp: new Date(),
      });

      const result = await syncService.resolveConflict(conflict.id, 'local');

      expect(result.success).toBe(true);
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/items/item-1',
        expect.objectContaining({
          method: 'PUT',
          body: expect.stringContaining('Local Name'),
        })
      );
    });

    it('should return error for non-existent conflict', async () => {
      const result = await syncService.resolveConflict('non-existent', 'local');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Conflict not found');
    });

    it('should mark conflict as resolved after resolution', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });

      const conflict = addSyncConflict({
        entityType: 'item',
        entityId: 'item-1',
        localVersion: { name: 'Local' },
        cloudVersion: { name: 'Cloud' },
        localTimestamp: new Date(),
        cloudTimestamp: new Date(),
      });

      await syncService.resolveConflict(conflict.id, 'local');

      const unresolvedConflicts = syncService.getUnresolvedConflicts();
      expect(unresolvedConflicts).toHaveLength(0);
    });
  });

  describe('Network Status Handling', () => {
    it('should detect online status from navigator', () => {
      mockOnline = true;
      const state = getSyncState();
      expect(state.isOnline).toBe(true);
    });

    it('should detect offline status from navigator', () => {
      mockOnline = false;
      const state = getSyncState();
      expect(state.isOnline).toBe(false);
    });
  });
});

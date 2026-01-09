/**
 * useSync Hook Tests
 * @jest-environment jsdom
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import { useSync } from '@/hooks/useSync';
import * as syncModule from '@/services/sync';

// Mock the sync service
jest.mock('@/services/sync', () => {
  const originalModule = jest.requireActual('@/services/sync');
  return {
    ...originalModule,
    getSyncState: jest.fn(),
    getSyncService: jest.fn(),
  };
});

const mockSyncService = {
  getUnresolvedConflicts: jest.fn().mockReturnValue([]),
  onStatusChange: jest.fn().mockReturnValue(() => {}),
  pushChanges: jest.fn().mockResolvedValue({ success: true, errors: [] }),
  pullChanges: jest.fn().mockResolvedValue({ success: true, updated: 0, errors: [] }),
  trackChange: jest.fn(),
  resolveConflict: jest.fn().mockResolvedValue({ success: true }),
};

describe('useSync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    (syncModule.getSyncService as jest.Mock).mockReturnValue(mockSyncService);
    (syncModule.getSyncState as jest.Mock).mockReturnValue({
      status: 'synced',
      lastSyncedAt: new Date(),
      pendingCount: 0,
      conflictCount: 0,
      isOnline: true,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('Initial State', () => {
    it('returns current sync state', () => {
      const { result } = renderHook(() => useSync());

      expect(result.current.state).toEqual({
        status: 'synced',
        lastSyncedAt: expect.any(Date),
        pendingCount: 0,
        conflictCount: 0,
        isOnline: true,
      });
    });

    it('returns empty conflicts array initially', () => {
      const { result } = renderHook(() => useSync());

      expect(result.current.conflicts).toEqual([]);
    });

    it('returns isSyncing as false initially', () => {
      const { result } = renderHook(() => useSync());

      expect(result.current.isSyncing).toBe(false);
    });
  });

  describe('State Change Subscription', () => {
    it('subscribes to sync status changes', () => {
      renderHook(() => useSync());

      expect(mockSyncService.onStatusChange).toHaveBeenCalled();
    });

    it('unsubscribes on unmount', () => {
      const unsubscribe = jest.fn();
      mockSyncService.onStatusChange.mockReturnValue(unsubscribe);

      const { unmount } = renderHook(() => useSync());
      unmount();

      expect(unsubscribe).toHaveBeenCalled();
    });

    it('updates state when sync status changes', () => {
      let statusChangeCallback: ((state: syncModule.SyncState) => void) | null = null;
      mockSyncService.onStatusChange.mockImplementation((cb) => {
        statusChangeCallback = cb;
        return () => {};
      });

      const { result } = renderHook(() => useSync());

      act(() => {
        statusChangeCallback?.({
          status: 'pending',
          lastSyncedAt: new Date(),
          pendingCount: 3,
          conflictCount: 0,
          isOnline: true,
        });
      });

      expect(result.current.state.status).toBe('pending');
      expect(result.current.state.pendingCount).toBe(3);
    });
  });

  describe('Push Changes', () => {
    it('calls sync service pushChanges', async () => {
      const { result } = renderHook(() => useSync());

      let pushResult: { success: boolean; errors: string[] } | undefined;
      await act(async () => {
        pushResult = await result.current.pushChanges();
      });

      expect(mockSyncService.pushChanges).toHaveBeenCalled();
      expect(pushResult).toEqual({ success: true, errors: [] });
    });

    it('sets isSyncing during push', async () => {
      let resolvePromise: () => void;
      mockSyncService.pushChanges.mockReturnValue(
        new Promise((resolve) => {
          resolvePromise = () => resolve({ success: true, errors: [] });
        })
      );

      const { result } = renderHook(() => useSync());

      let pushPromise: Promise<{ success: boolean; errors: string[] }>;
      act(() => {
        pushPromise = result.current.pushChanges();
      });

      expect(result.current.isSyncing).toBe(true);

      await act(async () => {
        resolvePromise!();
        await pushPromise;
      });

      expect(result.current.isSyncing).toBe(false);
    });
  });

  describe('Pull Changes', () => {
    it('calls sync service pullChanges with userId', async () => {
      const { result } = renderHook(() => useSync({ userId: 'user-123' }));

      await act(async () => {
        await result.current.pullChanges();
      });

      expect(mockSyncService.pullChanges).toHaveBeenCalledWith('user-123');
    });

    it('returns error when no userId provided', async () => {
      const { result } = renderHook(() => useSync());

      let pullResult: { success: boolean; updated: number; errors: string[] } | undefined;
      await act(async () => {
        pullResult = await result.current.pullChanges();
      });

      expect(pullResult).toEqual({
        success: false,
        updated: 0,
        errors: ['No user ID provided'],
      });
    });

    it('sets isSyncing during pull', async () => {
      let resolvePromise: () => void;
      mockSyncService.pullChanges.mockReturnValue(
        new Promise((resolve) => {
          resolvePromise = () => resolve({ success: true, updated: 0, errors: [] });
        })
      );

      const { result } = renderHook(() => useSync({ userId: 'user-123' }));

      let pullPromise: Promise<{ success: boolean; updated: number; errors: string[] }>;
      act(() => {
        pullPromise = result.current.pullChanges();
      });

      expect(result.current.isSyncing).toBe(true);

      await act(async () => {
        resolvePromise!();
        await pullPromise;
      });

      expect(result.current.isSyncing).toBe(false);
    });
  });

  describe('Track Change', () => {
    it('calls sync service trackChange', () => {
      const { result } = renderHook(() => useSync());

      act(() => {
        result.current.trackChange('item', 'item-123', 'create', { name: 'Test' });
      });

      expect(mockSyncService.trackChange).toHaveBeenCalledWith(
        'item',
        'item-123',
        'create',
        { name: 'Test' }
      );
    });
  });

  describe('Resolve Conflict', () => {
    it('calls sync service resolveConflict', async () => {
      const { result } = renderHook(() => useSync());

      let resolveResult: { success: boolean; error?: string } | undefined;
      await act(async () => {
        resolveResult = await result.current.resolveConflict('conflict-1', 'local');
      });

      expect(mockSyncService.resolveConflict).toHaveBeenCalledWith('conflict-1', 'local');
      expect(resolveResult).toEqual({ success: true });
    });
  });

  describe('Full Sync', () => {
    it('calls push and pull', async () => {
      const { result } = renderHook(() => useSync({ userId: 'user-123' }));

      await act(async () => {
        await result.current.sync();
      });

      expect(mockSyncService.pushChanges).toHaveBeenCalled();
      expect(mockSyncService.pullChanges).toHaveBeenCalledWith('user-123');
    });

    it('only pushes when no userId', async () => {
      const { result } = renderHook(() => useSync());

      await act(async () => {
        await result.current.sync();
      });

      expect(mockSyncService.pushChanges).toHaveBeenCalled();
      expect(mockSyncService.pullChanges).not.toHaveBeenCalled();
    });

    it('sets isSyncing during full sync', async () => {
      let resolvePush: () => void;
      let resolvePull: () => void;

      mockSyncService.pushChanges.mockReturnValue(
        new Promise((resolve) => {
          resolvePush = () => resolve({ success: true, errors: [] });
        })
      );
      mockSyncService.pullChanges.mockReturnValue(
        new Promise((resolve) => {
          resolvePull = () => resolve({ success: true, updated: 0, errors: [] });
        })
      );

      const { result } = renderHook(() => useSync({ userId: 'user-123' }));

      let syncPromise: Promise<void>;
      act(() => {
        syncPromise = result.current.sync();
      });

      expect(result.current.isSyncing).toBe(true);

      await act(async () => {
        resolvePush!();
        resolvePull!();
        await syncPromise;
      });

      expect(result.current.isSyncing).toBe(false);
    });
  });

  describe('Auto Sync', () => {
    it('syncs on mount when autoSync is true', async () => {
      renderHook(() => useSync({ autoSync: true, userId: 'user-123' }));

      await waitFor(() => {
        expect(mockSyncService.pushChanges).toHaveBeenCalled();
      });
    });

    it('does not sync on mount when autoSync is false', () => {
      renderHook(() => useSync({ autoSync: false }));

      expect(mockSyncService.pushChanges).not.toHaveBeenCalled();
    });

    it('does not auto sync when offline', () => {
      (syncModule.getSyncState as jest.Mock).mockReturnValue({
        status: 'offline',
        lastSyncedAt: new Date(),
        pendingCount: 0,
        conflictCount: 0,
        isOnline: false,
      });

      renderHook(() => useSync({ autoSync: true }));

      expect(mockSyncService.pushChanges).not.toHaveBeenCalled();
    });
  });

  describe('Sync Interval', () => {
    it('syncs periodically when interval is set', async () => {
      renderHook(() => useSync({ syncInterval: 5000, userId: 'user-123' }));

      // Initial state - no sync yet
      expect(mockSyncService.pushChanges).not.toHaveBeenCalled();

      // Fast forward and flush promises
      await act(async () => {
        jest.advanceTimersByTime(5000);
        await Promise.resolve();
      });

      expect(mockSyncService.pushChanges).toHaveBeenCalledTimes(1);

      // Clear and advance for another interval
      await act(async () => {
        jest.advanceTimersByTime(5000);
        await Promise.resolve();
      });

      expect(mockSyncService.pushChanges).toHaveBeenCalledTimes(2);
    });

    it('does not sync periodically when interval is 0', () => {
      renderHook(() => useSync({ syncInterval: 0 }));

      act(() => {
        jest.advanceTimersByTime(10000);
      });

      expect(mockSyncService.pushChanges).not.toHaveBeenCalled();
    });

    it('clears interval on unmount', () => {
      const { unmount } = renderHook(() =>
        useSync({ syncInterval: 5000, userId: 'user-123' })
      );

      unmount();

      act(() => {
        jest.advanceTimersByTime(10000);
      });

      // Should not have been called since we unmounted
      expect(mockSyncService.pushChanges).not.toHaveBeenCalled();
    });
  });

  describe('Conflicts', () => {
    it('returns unresolved conflicts', () => {
      const mockConflicts = [
        {
          id: 'conflict-1',
          entityType: 'item' as const,
          entityId: 'item-1',
          localVersion: { name: 'Local' },
          cloudVersion: { name: 'Cloud' },
          localTimestamp: new Date(),
          cloudTimestamp: new Date(),
        },
      ];
      mockSyncService.getUnresolvedConflicts.mockReturnValue(mockConflicts);

      const { result } = renderHook(() => useSync());

      expect(result.current.conflicts).toEqual(mockConflicts);
    });

    it('updates conflicts when status changes', () => {
      const initialConflicts = [{ id: 'conflict-1' }];
      const updatedConflicts = [{ id: 'conflict-1' }, { id: 'conflict-2' }];

      mockSyncService.getUnresolvedConflicts
        .mockReturnValueOnce(initialConflicts)
        .mockReturnValue(updatedConflicts);

      let statusChangeCallback: ((state: syncModule.SyncState) => void) | null = null;
      mockSyncService.onStatusChange.mockImplementation((cb) => {
        statusChangeCallback = cb;
        return () => {};
      });

      const { result } = renderHook(() => useSync());

      expect(result.current.conflicts).toHaveLength(1);

      act(() => {
        statusChangeCallback?.({
          status: 'pending',
          lastSyncedAt: new Date(),
          pendingCount: 1,
          conflictCount: 2,
          isOnline: true,
        });
      });

      expect(result.current.conflicts).toHaveLength(2);
    });
  });
});

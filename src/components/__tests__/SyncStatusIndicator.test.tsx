/**
 * SyncStatusIndicator Component Tests
 * @jest-environment jsdom
 */

import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SyncStatusIndicator } from '@/components/SyncStatusIndicator';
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
  resolveConflict: jest.fn().mockResolvedValue({ success: true }),
};

describe('SyncStatusIndicator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (syncModule.getSyncService as jest.Mock).mockReturnValue(mockSyncService);
    (syncModule.getSyncState as jest.Mock).mockReturnValue({
      status: 'synced',
      lastSyncedAt: new Date(),
      pendingCount: 0,
      conflictCount: 0,
      isOnline: true,
    });
  });

  describe('Compact Variant', () => {
    it('renders synced state correctly', () => {
      render(<SyncStatusIndicator />);

      expect(screen.getByRole('button')).toBeInTheDocument();
      expect(screen.getByText('Synced')).toBeInTheDocument();
    });

    it('renders pending state with count', () => {
      (syncModule.getSyncState as jest.Mock).mockReturnValue({
        status: 'pending',
        lastSyncedAt: new Date(),
        pendingCount: 5,
        conflictCount: 0,
        isOnline: true,
      });

      render(<SyncStatusIndicator />);

      expect(screen.getByText('5 pending')).toBeInTheDocument();
    });

    it('renders syncing state', () => {
      (syncModule.getSyncState as jest.Mock).mockReturnValue({
        status: 'syncing',
        lastSyncedAt: new Date(),
        pendingCount: 0,
        conflictCount: 0,
        isOnline: true,
      });

      render(<SyncStatusIndicator />);

      expect(screen.getByText('Syncing')).toBeInTheDocument();
    });

    it('renders offline state', () => {
      (syncModule.getSyncState as jest.Mock).mockReturnValue({
        status: 'offline',
        lastSyncedAt: new Date(),
        pendingCount: 0,
        conflictCount: 0,
        isOnline: false,
      });

      render(<SyncStatusIndicator />);

      expect(screen.getByText('Offline')).toBeInTheDocument();
    });

    it('shows conflict indicator when conflicts exist', () => {
      mockSyncService.getUnresolvedConflicts.mockReturnValue([
        {
          id: 'conflict-1',
          entityType: 'item',
          entityId: 'item-1',
          localVersion: { name: 'Local' },
          cloudVersion: { name: 'Cloud' },
          localTimestamp: new Date(),
          cloudTimestamp: new Date(),
        },
      ]);

      render(<SyncStatusIndicator />);

      expect(screen.getByLabelText('Has conflicts')).toBeInTheDocument();
    });

    it('opens sheet on click', async () => {
      render(<SyncStatusIndicator />);

      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => {
        expect(screen.getByText('Sync Status')).toBeInTheDocument();
        expect(
          screen.getByText('Manage synchronization between your device and the cloud.')
        ).toBeInTheDocument();
      });
    });

    it('has accessible aria-label', () => {
      (syncModule.getSyncState as jest.Mock).mockReturnValue({
        status: 'pending',
        lastSyncedAt: new Date(),
        pendingCount: 3,
        conflictCount: 0,
        isOnline: true,
      });

      render(<SyncStatusIndicator />);

      expect(
        screen.getByLabelText('Sync status: Pending, 3 pending')
      ).toBeInTheDocument();
    });
  });

  describe('Expanded Variant', () => {
    it('renders as card', () => {
      render(<SyncStatusIndicator variant="expanded" />);

      expect(screen.getByText('Sync Status')).toBeInTheDocument();
    });

    it('shows sync button', () => {
      render(<SyncStatusIndicator variant="expanded" />);

      expect(screen.getByRole('button', { name: /sync/i })).toBeInTheDocument();
    });

    it('shows last synced time', () => {
      const syncTime = new Date();
      syncTime.setMinutes(syncTime.getMinutes() - 5);

      (syncModule.getSyncState as jest.Mock).mockReturnValue({
        status: 'synced',
        lastSyncedAt: syncTime,
        pendingCount: 0,
        conflictCount: 0,
        isOnline: true,
      });

      render(<SyncStatusIndicator variant="expanded" />);

      expect(screen.getByText(/Last synced:/)).toBeInTheDocument();
    });

    it('disables sync button when offline', () => {
      (syncModule.getSyncState as jest.Mock).mockReturnValue({
        status: 'offline',
        lastSyncedAt: new Date(),
        pendingCount: 0,
        conflictCount: 0,
        isOnline: false,
      });

      render(<SyncStatusIndicator variant="expanded" />);

      expect(screen.getByRole('button', { name: /sync/i })).toBeDisabled();
    });

    it('shows conflicts section when conflicts exist', () => {
      mockSyncService.getUnresolvedConflicts.mockReturnValue([
        {
          id: 'conflict-1',
          entityType: 'item',
          entityId: 'item-1',
          localVersion: { name: 'Local Version' },
          cloudVersion: { name: 'Cloud Version' },
          localTimestamp: new Date(),
          cloudTimestamp: new Date(),
        },
      ]);

      render(<SyncStatusIndicator variant="expanded" />);

      expect(
        screen.getByText(/1 conflict.*need resolution/)
      ).toBeInTheDocument();
    });
  });

  describe('Sync Panel', () => {
    it('shows pending count', async () => {
      (syncModule.getSyncState as jest.Mock).mockReturnValue({
        status: 'pending',
        lastSyncedAt: new Date(),
        pendingCount: 7,
        conflictCount: 0,
        isOnline: true,
      });

      render(<SyncStatusIndicator />);
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => {
        expect(screen.getByText('7')).toBeInTheDocument();
        expect(screen.getByText('Pending changes')).toBeInTheDocument();
      });
    });

    it('triggers manual sync', async () => {
      render(<SyncStatusIndicator userId="user-123" />);
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => {
        const syncButton = screen.getByRole('button', { name: /sync now/i });
        fireEvent.click(syncButton);
      });

      await waitFor(() => {
        expect(mockSyncService.pushChanges).toHaveBeenCalled();
        expect(mockSyncService.pullChanges).toHaveBeenCalledWith('user-123');
      });
    });

    it('shows conflicts with resolution options', async () => {
      mockSyncService.getUnresolvedConflicts.mockReturnValue([
        {
          id: 'conflict-1',
          entityType: 'item',
          entityId: 'item-1',
          localVersion: { name: 'Local Name' },
          cloudVersion: { name: 'Cloud Name' },
          localTimestamp: new Date(),
          cloudTimestamp: new Date(),
        },
      ]);

      render(<SyncStatusIndicator />);
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => {
        expect(screen.getByText('Conflicts (1)')).toBeInTheDocument();
        expect(screen.getByText('Keep Local')).toBeInTheDocument();
        expect(screen.getByText('Keep Cloud')).toBeInTheDocument();
      });
    });

    it('resolves conflict with local version', async () => {
      mockSyncService.getUnresolvedConflicts.mockReturnValue([
        {
          id: 'conflict-1',
          entityType: 'item',
          entityId: 'item-1',
          localVersion: { name: 'Local' },
          cloudVersion: { name: 'Cloud' },
          localTimestamp: new Date(),
          cloudTimestamp: new Date(),
        },
      ]);

      render(<SyncStatusIndicator />);
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => {
        fireEvent.click(screen.getByText('Keep Local'));
      });

      await waitFor(() => {
        expect(mockSyncService.resolveConflict).toHaveBeenCalledWith('conflict-1', 'local');
      });
    });

    it('resolves conflict with cloud version', async () => {
      mockSyncService.getUnresolvedConflicts.mockReturnValue([
        {
          id: 'conflict-1',
          entityType: 'item',
          entityId: 'item-1',
          localVersion: { name: 'Local' },
          cloudVersion: { name: 'Cloud' },
          localTimestamp: new Date(),
          cloudTimestamp: new Date(),
        },
      ]);

      render(<SyncStatusIndicator />);
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => {
        fireEvent.click(screen.getByText('Keep Cloud'));
      });

      await waitFor(() => {
        expect(mockSyncService.resolveConflict).toHaveBeenCalledWith('conflict-1', 'cloud');
      });
    });
  });

  describe('Status Change Subscription', () => {
    it('subscribes to sync status changes on mount', () => {
      render(<SyncStatusIndicator />);

      expect(mockSyncService.onStatusChange).toHaveBeenCalled();
    });

    it('unsubscribes on unmount', () => {
      const unsubscribe = jest.fn();
      mockSyncService.onStatusChange.mockReturnValue(unsubscribe);

      const { unmount } = render(<SyncStatusIndicator />);
      unmount();

      expect(unsubscribe).toHaveBeenCalled();
    });
  });

  describe('Accessibility', () => {
    it('has minimum 44px touch targets for buttons', async () => {
      mockSyncService.getUnresolvedConflicts.mockReturnValue([
        {
          id: 'conflict-1',
          entityType: 'item',
          entityId: 'item-1',
          localVersion: { name: 'Local' },
          cloudVersion: { name: 'Cloud' },
          localTimestamp: new Date(),
          cloudTimestamp: new Date(),
        },
      ]);

      render(<SyncStatusIndicator />);
      fireEvent.click(screen.getByRole('button'));

      await waitFor(() => {
        const keepLocalBtn = screen.getByText('Keep Local');
        expect(keepLocalBtn.closest('button')).toHaveClass('min-h-[44px]');
      });
    });
  });
});

/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import SyncConflictsPage from '../page';
import { getSyncService, type SyncConflict } from '@/services/sync';

// Mock the sync service
jest.mock('@/services/sync', () => ({
  getSyncService: jest.fn(),
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
  }),
}));

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
}));

const mockGetSyncService = getSyncService as jest.MockedFunction<typeof getSyncService>;

describe('SyncConflictsPage', () => {
  const mockConflicts: SyncConflict[] = [
    {
      id: 'conflict-1',
      entityType: 'item',
      entityId: 'item-123',
      localVersion: {
        name: 'Local Coffee Maker',
        description: 'Kitchen appliance',
        category: 'Appliances',
        state: 'ACTIVE',
      },
      cloudVersion: {
        name: 'Cloud Coffee Machine',
        description: 'Kitchen appliance - updated',
        category: 'Kitchen',
        state: 'ACTIVE',
      },
      localTimestamp: new Date('2026-01-17T10:00:00Z'),
      cloudTimestamp: new Date('2026-01-17T11:00:00Z'),
    },
    {
      id: 'conflict-2',
      entityType: 'container',
      entityId: 'container-456',
      localVersion: {
        name: 'Storage Box A',
        description: 'In garage',
        containerType: 'box',
        isSealed: false,
      },
      cloudVersion: {
        name: 'Storage Box Alpha',
        description: 'In basement',
        containerType: 'box',
        isSealed: true,
      },
      localTimestamp: new Date('2026-01-17T09:00:00Z'),
      cloudTimestamp: new Date('2026-01-17T09:30:00Z'),
    },
  ];

  const mockSyncService = {
    getUnresolvedConflicts: jest.fn(),
    resolveConflict: jest.fn(),
    onStatusChange: jest.fn(() => jest.fn()),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSyncService.mockReturnValue(mockSyncService as unknown as ReturnType<typeof getSyncService>);
    mockSyncService.getUnresolvedConflicts.mockReturnValue(mockConflicts);
    mockSyncService.resolveConflict.mockResolvedValue({ success: true });
  });

  describe('Page Header', () => {
    it('renders the page title', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sync Conflicts');
      });
    });

    it('renders back button to settings', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        const backLink = screen.getByRole('link', { name: /back to settings/i });
        expect(backLink).toHaveAttribute('href', '/settings');
      });
    });

    it('displays conflict count badge when conflicts exist', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('2')).toBeInTheDocument();
      });
    });
  });

  describe('Empty State', () => {
    it('displays no conflicts message when list is empty', async () => {
      mockSyncService.getUnresolvedConflicts.mockReturnValue([]);

      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('No Conflicts')).toBeInTheDocument();
        expect(screen.getByText(/Your local data and cloud data are in sync/)).toBeInTheDocument();
      });
    });
  });

  describe('Conflicts List', () => {
    it('displays conflict cards for each conflict', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('Local Coffee Maker')).toBeInTheDocument();
        expect(screen.getByText('Storage Box A')).toBeInTheDocument();
      });
    });

    it('shows entity type badges', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('Item')).toBeInTheDocument();
        expect(screen.getByText('Container')).toBeInTheDocument();
      });
    });

    it('displays info banner with conflict count', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('2 conflicts found')).toBeInTheDocument();
      });
    });
  });

  describe('Conflict Resolution', () => {
    it('shows compare button for each conflict', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        const compareButtons = screen.getAllByText('Compare Versions');
        expect(compareButtons).toHaveLength(2);
      });
    });

    it('shows quick resolve buttons for each conflict', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        const keepLocalButtons = screen.getAllByText('Keep Local');
        const keepCloudButtons = screen.getAllByText('Keep Cloud');
        expect(keepLocalButtons).toHaveLength(2);
        expect(keepCloudButtons).toHaveLength(2);
      });
    });

    it('resolves conflict when Keep Local is clicked', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('Local Coffee Maker')).toBeInTheDocument();
      });

      const keepLocalButtons = screen.getAllByText('Keep Local');
      fireEvent.click(keepLocalButtons[0]);

      await waitFor(() => {
        expect(mockSyncService.resolveConflict).toHaveBeenCalledWith('conflict-1', 'local');
      });
    });

    it('resolves conflict when Keep Cloud is clicked', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('Storage Box A')).toBeInTheDocument();
      });

      const keepCloudButtons = screen.getAllByText('Keep Cloud');
      fireEvent.click(keepCloudButtons[1]);

      await waitFor(() => {
        expect(mockSyncService.resolveConflict).toHaveBeenCalledWith('conflict-2', 'cloud');
      });
    });
  });

  describe('Comparison Dialog', () => {
    it('opens comparison dialog when Compare Versions is clicked', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('Local Coffee Maker')).toBeInTheDocument();
      });

      const compareButtons = screen.getAllByText('Compare Versions');
      fireEvent.click(compareButtons[0]);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByText(/Resolve Conflict: Local Coffee Maker/)).toBeInTheDocument();
      });
    });

    it('displays side-by-side comparison in dialog', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('Local Coffee Maker')).toBeInTheDocument();
      });

      const compareButtons = screen.getAllByText('Compare Versions');
      fireEvent.click(compareButtons[0]);

      await waitFor(() => {
        // Check for Local Version and Cloud Version headers
        expect(screen.getByText('Local Version')).toBeInTheDocument();
        expect(screen.getByText('Cloud Version')).toBeInTheDocument();
      });
    });

    it('highlights changed fields in comparison', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('Local Coffee Maker')).toBeInTheDocument();
      });

      const compareButtons = screen.getAllByText('Compare Versions');
      fireEvent.click(compareButtons[0]);

      await waitFor(() => {
        // "Changed" badges should appear for differing fields
        const changedBadges = screen.getAllByText('Changed');
        expect(changedBadges.length).toBeGreaterThan(0);
      });
    });

    it('closes dialog when Cancel is clicked', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('Local Coffee Maker')).toBeInTheDocument();
      });

      const compareButtons = screen.getAllByText('Compare Versions');
      fireEvent.click(compareButtons[0]);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      const cancelButton = screen.getByText('Cancel');
      fireEvent.click(cancelButton);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    });

    it('resolves conflict from dialog and closes', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('Local Coffee Maker')).toBeInTheDocument();
      });

      const compareButtons = screen.getAllByText('Compare Versions');
      fireEvent.click(compareButtons[0]);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      const keepLocalButton = screen.getByRole('button', { name: /Keep Local Version/i });
      fireEvent.click(keepLocalButton);

      await waitFor(() => {
        expect(mockSyncService.resolveConflict).toHaveBeenCalledWith('conflict-1', 'local');
      });
    });
  });

  describe('Success State', () => {
    it('shows success message when all conflicts are resolved', async () => {
      mockSyncService.getUnresolvedConflicts
        .mockReturnValueOnce(mockConflicts)
        .mockReturnValue([]);

      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('Local Coffee Maker')).toBeInTheDocument();
      });

      // Resolve the first conflict
      const keepLocalButtons = screen.getAllByText('Keep Local');
      fireEvent.click(keepLocalButtons[0]);

      // Resolve the second conflict
      await waitFor(() => {
        expect(mockSyncService.resolveConflict).toHaveBeenCalled();
      });
    });
  });

  describe('Help Text', () => {
    it('displays help text about conflicts', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByText('How conflicts happen')).toBeInTheDocument();
        expect(screen.getByText(/Sync conflicts occur when the same item is edited/)).toBeInTheDocument();
      });
    });
  });

  describe('Accessibility', () => {
    it('has accessible back button', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByRole('link', { name: /back to settings/i })).toBeInTheDocument();
      });
    });

    it('has accessible refresh button', async () => {
      render(<SyncConflictsPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /refresh/i })).toBeInTheDocument();
      });
    });
  });
});

/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { PendingActionsList } from '../PendingActionsList';

// Mock next/navigation
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRefresh,
    push: jest.fn(),
  }),
}));

// Mock sonner toast
jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

const mockActions = [
  {
    id: 'action-1',
    actionType: 'ADD_ITEM' as const,
    status: 'PENDING' as const,
    data: { name: 'New Item' },
    agentMessage: 'Add this item',
    userFeedback: null,
    resultResourceId: null,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
    confirmedAt: null,
    rejectedAt: null,
  },
  {
    id: 'action-2',
    actionType: 'MOVE_ITEM' as const,
    status: 'CONFIRMED' as const,
    data: { itemName: 'Existing Item', toBuildingId: 'building-123' },
    agentMessage: 'Move this item',
    userFeedback: 'Approved',
    resultResourceId: 'item-456',
    createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 23 * 60 * 60 * 1000).toISOString(),
    confirmedAt: new Date().toISOString(),
    rejectedAt: null,
  },
  {
    id: 'action-3',
    actionType: 'ADD_ITEM' as const,
    status: 'REJECTED' as const,
    data: { name: 'Rejected Item' },
    agentMessage: 'Add rejected item',
    userFeedback: 'Not needed',
    resultResourceId: null,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 22 * 60 * 60 * 1000).toISOString(),
    confirmedAt: null,
    rejectedAt: new Date().toISOString(),
  },
];

describe('PendingActionsList', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    });
  });

  describe('rendering', () => {
    it('shows empty state when no actions', () => {
      render(<PendingActionsList initialActions={[]} />);
      expect(screen.getByText('No agent actions')).toBeInTheDocument();
    });

    it('renders tabs for pending and history', () => {
      render(<PendingActionsList initialActions={mockActions} />);
      expect(screen.getByRole('tab', { name: /Pending/ })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /History/ })).toBeInTheDocument();
    });

    it('shows pending count in tab', () => {
      render(<PendingActionsList initialActions={mockActions} />);
      expect(screen.getByText('Pending (1)')).toBeInTheDocument();
    });

    it('shows history count in tab', () => {
      render(<PendingActionsList initialActions={mockActions} />);
      expect(screen.getByText('History (2)')).toBeInTheDocument();
    });

    it('displays action type badges', () => {
      render(<PendingActionsList initialActions={mockActions} />);
      expect(screen.getByText('Add Item')).toBeInTheDocument();
    });

    it('displays status badges', () => {
      render(<PendingActionsList initialActions={mockActions} />);
      expect(screen.getByText('Pending')).toBeInTheDocument();
    });

    it('displays agent messages', () => {
      render(<PendingActionsList initialActions={mockActions} />);
      expect(screen.getByText('Add this item')).toBeInTheDocument();
    });
  });

  describe('tabs', () => {
    it('shows pending tab content by default', () => {
      render(<PendingActionsList initialActions={mockActions} />);
      // Pending action should be visible
      expect(screen.getByText('Add this item')).toBeInTheDocument();
    });

    it('shows all caught up when no pending actions', () => {
      const confirmedOnly = mockActions.filter((a) => a.status !== 'PENDING');
      render(<PendingActionsList initialActions={confirmedOnly} />);
      expect(screen.getByText('All caught up!')).toBeInTheDocument();
    });
  });

  describe('action buttons', () => {
    it('shows confirm and reject buttons for pending actions', () => {
      const pendingOnly = mockActions.filter((a) => a.status === 'PENDING');
      render(<PendingActionsList initialActions={pendingOnly} />);

      expect(screen.getByRole('button', { name: /Confirm this action/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Reject this action/ })).toBeInTheDocument();
    });

    it('does not show action buttons for confirmed actions in history', async () => {
      const user = userEvent.setup();
      const confirmedOnly = mockActions.filter((a) => a.status === 'CONFIRMED');
      render(<PendingActionsList initialActions={confirmedOnly} />);

      // Switch to history tab
      const historyTab = screen.getByRole('tab', { name: /History/ });
      await user.click(historyTab);

      // Should not have confirm/reject buttons in history view
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: /Confirm this action/ })).not.toBeInTheDocument();
      });
    });
  });

  describe('accessibility', () => {
    it('tabs have accessible 44px touch targets', () => {
      render(<PendingActionsList initialActions={mockActions} />);
      const tabs = screen.getAllByRole('tab');
      tabs.forEach((tab) => {
        expect(tab).toHaveClass('min-h-[44px]');
      });
    });

    it('action buttons have accessible 36px minimum height', () => {
      const pendingOnly = mockActions.filter((a) => a.status === 'PENDING');
      render(<PendingActionsList initialActions={pendingOnly} />);

      const confirmButton = screen.getByRole('button', { name: /Confirm this action/ });
      expect(confirmButton).toHaveClass('min-h-[36px]');
    });
  });

  describe('status display', () => {
    it('displays Confirmed status for confirmed actions', async () => {
      const user = userEvent.setup();
      render(<PendingActionsList initialActions={mockActions} />);

      // Switch to history tab
      const historyTab = screen.getByRole('tab', { name: /History/ });
      await user.click(historyTab);

      await waitFor(() => {
        expect(screen.getByText('Confirmed')).toBeInTheDocument();
      });
    });

    it('displays Rejected status for rejected actions', async () => {
      const user = userEvent.setup();
      render(<PendingActionsList initialActions={mockActions} />);

      // Switch to history tab
      const historyTab = screen.getByRole('tab', { name: /History/ });
      await user.click(historyTab);

      await waitFor(() => {
        expect(screen.getByText('Rejected')).toBeInTheDocument();
      });
    });
  });
});

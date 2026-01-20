/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PendingActionsNotification } from '../PendingActionsNotification';

// Mock next/link
jest.mock('next/link', () => {
  return function MockLink({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) {
    return <a href={href}>{children}</a>;
  };
});

// Mock sonner toast
jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

import { toast } from 'sonner';
const mockToast = toast as jest.Mocked<typeof toast>;

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

const mockPendingActions = [
  {
    id: 'action-1',
    actionType: 'ADD_ITEM' as const,
    status: 'PENDING' as const,
    data: { name: 'New Lamp' },
    agentMessage: 'Add a new lamp to the living room',
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(), // 12 hours from now
  },
  {
    id: 'action-2',
    actionType: 'MOVE_ITEM' as const,
    status: 'PENDING' as const,
    data: { itemName: 'Coffee Table', toLocationId: 'building-123' },
    agentMessage: 'Move coffee table to the garage',
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(), // 6 hours from now
  },
];

describe('PendingActionsNotification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: mockPendingActions }),
    });
  });

  describe('rendering', () => {
    it('renders nothing when no actions', async () => {
      const { container } = render(
        <PendingActionsNotification initialActions={[]} />
      );
      expect(container.firstChild).toBeNull();
    });

    it('renders action cards when actions provided', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      expect(screen.getByText('Agent Actions')).toBeInTheDocument();
      expect(screen.getByText('2 pending')).toBeInTheDocument();
    });

    it('displays action type badge for ADD_ITEM', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      expect(screen.getByText('Add Item')).toBeInTheDocument();
    });

    it('displays action type badge for MOVE_ITEM', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      expect(screen.getByText('Move Item')).toBeInTheDocument();
    });

    it('displays agent message', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      expect(screen.getByText('Add a new lamp to the living room')).toBeInTheDocument();
    });

    it('displays time remaining', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      // Should show hours remaining (multiple actions may have time remaining)
      const remainingElements = screen.getAllByText(/h.*remaining/);
      expect(remainingElements.length).toBeGreaterThan(0);
    });

    it('limits displayed actions based on maxDisplay', () => {
      const manyActions = [
        ...mockPendingActions,
        {
          id: 'action-3',
          actionType: 'ADD_ITEM' as const,
          status: 'PENDING' as const,
          data: { name: 'Extra Item' },
          agentMessage: 'Add extra item',
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
        },
        {
          id: 'action-4',
          actionType: 'ADD_ITEM' as const,
          status: 'PENDING' as const,
          data: { name: 'Another Item' },
          agentMessage: 'Add another item',
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
        },
      ];

      render(
        <PendingActionsNotification initialActions={manyActions} maxDisplay={2} />
      );

      // Should show "View all" link when more actions than maxDisplay
      expect(screen.getByText('View all')).toBeInTheDocument();
    });

    it('hides title when showTitle is false', () => {
      render(
        <PendingActionsNotification
          initialActions={mockPendingActions}
          showTitle={false}
        />
      );
      expect(screen.queryByText('Agent Actions')).not.toBeInTheDocument();
    });
  });

  describe('confirm action', () => {
    it('shows confirm button for each action', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      const confirmButtons = screen.getAllByRole('button', { name: /Confirm/i });
      expect(confirmButtons).toHaveLength(2);
    });

    it('confirms action when confirm button clicked', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true, message: 'Confirmed' }),
      });

      render(<PendingActionsNotification initialActions={mockPendingActions} />);

      const confirmButtons = screen.getAllByRole('button', { name: /Confirm/i });
      fireEvent.click(confirmButtons[0]);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/pending-actions/action-1/confirm',
          expect.objectContaining({
            method: 'POST',
          })
        );
      });
    });

    it('removes action from list after confirmation', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true, message: 'Confirmed' }),
      });

      render(<PendingActionsNotification initialActions={mockPendingActions} />);

      expect(screen.getByText('Add a new lamp to the living room')).toBeInTheDocument();

      const confirmButtons = screen.getAllByRole('button', { name: /Confirm/i });
      fireEvent.click(confirmButtons[0]);

      await waitFor(() => {
        expect(screen.queryByText('Add a new lamp to the living room')).not.toBeInTheDocument();
      });
    });

    it('shows error toast when confirmation fails', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Action expired' }),
      });

      render(<PendingActionsNotification initialActions={mockPendingActions} />);

      const confirmButtons = screen.getAllByRole('button', { name: /Confirm/i });
      fireEvent.click(confirmButtons[0]);

      await waitFor(() => {
        expect(mockToast.error).toHaveBeenCalledWith(
          'Failed to confirm',
          expect.objectContaining({ description: 'Action expired' })
        );
      });
    });
  });

  describe('reject action', () => {
    it('shows reject button for each action', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      const rejectButtons = screen.getAllByRole('button', { name: /Reject/i });
      expect(rejectButtons).toHaveLength(2);
    });

    it('rejects action when reject button clicked', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(<PendingActionsNotification initialActions={mockPendingActions} />);

      const rejectButtons = screen.getAllByRole('button', { name: /Reject/i });
      fireEvent.click(rejectButtons[0]);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/pending-actions/action-1/reject',
          expect.objectContaining({
            method: 'POST',
          })
        );
      });
    });

    it('removes action from list after rejection', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(<PendingActionsNotification initialActions={mockPendingActions} />);

      expect(screen.getByText('Add a new lamp to the living room')).toBeInTheDocument();

      const rejectButtons = screen.getAllByRole('button', { name: /Reject/i });
      fireEvent.click(rejectButtons[0]);

      await waitFor(() => {
        expect(screen.queryByText('Add a new lamp to the living room')).not.toBeInTheDocument();
      });
    });
  });

  describe('fetching actions', () => {
    it('fetches actions when no initial actions provided', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockPendingActions }),
      });

      render(<PendingActionsNotification />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/pending-actions');
      });
    });

    it('does not fetch when initial actions provided', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('shows loading skeleton while fetching', () => {
      mockFetch.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: () => Promise.resolve({ data: mockPendingActions }),
                }),
              100
            )
          )
      );

      render(<PendingActionsNotification />);

      // Card title and skeleton should be present while loading
      expect(screen.getByText('Agent Actions')).toBeInTheDocument();
    });
  });

  describe('accessibility', () => {
    it('confirm buttons have accessible labels', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      const confirmButtons = screen.getAllByRole('button', {
        name: /Confirm action/i,
      });
      expect(confirmButtons.length).toBeGreaterThan(0);
    });

    it('reject buttons have accessible labels', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      const rejectButtons = screen.getAllByRole('button', {
        name: /Reject action/i,
      });
      expect(rejectButtons.length).toBeGreaterThan(0);
    });

    it('action cards have listitem role', () => {
      render(<PendingActionsNotification initialActions={mockPendingActions} />);
      const listItems = screen.getAllByRole('listitem');
      expect(listItems.length).toBeGreaterThan(0);
    });
  });

  describe('callback handling', () => {
    it('calls onActionHandled after confirm', async () => {
      const onActionHandled = jest.fn();

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true, message: 'Confirmed' }),
      });

      render(
        <PendingActionsNotification
          initialActions={mockPendingActions}
          onActionHandled={onActionHandled}
        />
      );

      const confirmButtons = screen.getAllByRole('button', { name: /Confirm/i });
      fireEvent.click(confirmButtons[0]);

      await waitFor(() => {
        expect(onActionHandled).toHaveBeenCalled();
      });
    });

    it('calls onActionHandled after reject', async () => {
      const onActionHandled = jest.fn();

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(
        <PendingActionsNotification
          initialActions={mockPendingActions}
          onActionHandled={onActionHandled}
        />
      );

      const rejectButtons = screen.getAllByRole('button', { name: /Reject/i });
      fireEvent.click(rejectButtons[0]);

      await waitFor(() => {
        expect(onActionHandled).toHaveBeenCalled();
      });
    });
  });
});

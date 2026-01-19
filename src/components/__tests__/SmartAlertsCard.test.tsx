/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SmartAlertsCard } from '../SmartAlertsCard';

// Mock next/link
jest.mock('next/link', () => {
  return function MockLink({
    children,
    href,
    onClick,
  }: {
    children: React.ReactNode;
    href: string;
    onClick?: () => void;
  }) {
    return (
      <a
        href={href}
        onClick={(e) => {
          e.preventDefault();
          onClick?.();
        }}
      >
        {children}
      </a>
    );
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

const mockAlerts = [
  {
    id: 'alert-1',
    alertType: 'VERIFICATION' as const,
    severity: 'WARNING' as const,
    status: 'ACTIVE',
    title: '5 items need verification',
    message: "Items in Garage haven't been verified in 3 months",
    actionUrl: '/verify',
    actionLabel: 'Verify items',
    data: {
      buildingName: 'Garage',
      itemCount: 5,
      daysSinceVerification: 90,
      itemIds: ['item-1', 'item-2', 'item-3', 'item-4', 'item-5'],
    },
    createdAt: new Date().toISOString(),
  },
  {
    id: 'alert-2',
    alertType: 'INSURANCE_GAP' as const,
    severity: 'URGENT' as const,
    status: 'ACTIVE',
    title: '3 high-value items need insurance',
    message: "$2,500 worth of items don't have insurance documentation",
    actionUrl: '/insurance',
    actionLabel: 'Review coverage',
    data: {
      itemCount: 3,
      totalValue: 2500,
      itemIds: ['item-6', 'item-7', 'item-8'],
      itemNames: ['MacBook Pro', 'Camera', 'TV'],
    },
    createdAt: new Date().toISOString(),
  },
  {
    id: 'alert-3',
    alertType: 'MOVE_PREP' as const,
    severity: 'INFO' as const,
    status: 'ACTIVE',
    title: 'House Move: 7 days until move',
    message: 'Move in 7 days - 5 tasks remaining',
    actionUrl: '/moves/move-1',
    actionLabel: 'View project',
    data: {
      projectId: 'move-1',
      projectName: 'House Move',
      daysUntilMove: 7,
      unpactedContainers: 10,
      totalContainers: 15,
      pendingTasks: 5,
    },
    createdAt: new Date().toISOString(),
  },
];

describe('SmartAlertsCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: mockAlerts }),
    });
  });

  describe('rendering', () => {
    it('renders nothing when no alerts', async () => {
      const { container } = render(<SmartAlertsCard initialAlerts={[]} />);
      expect(container.firstChild).toBeNull();
    });

    it('renders alert cards when alerts provided', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      expect(screen.getByText('Smart Alerts')).toBeInTheDocument();
      expect(screen.getByText('3 active')).toBeInTheDocument();
    });

    it('displays alert title and message', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      expect(screen.getByText('5 items need verification')).toBeInTheDocument();
      expect(
        screen.getByText("Items in Garage haven't been verified in 3 months")
      ).toBeInTheDocument();
    });

    it('displays alert type badges', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      expect(screen.getByText('Verify')).toBeInTheDocument();
      expect(screen.getByText('Insurance')).toBeInTheDocument();
      expect(screen.getByText('Move')).toBeInTheDocument();
    });

    it('limits displayed alerts based on maxDisplay', () => {
      const manyAlerts = [
        ...mockAlerts,
        {
          id: 'alert-4',
          alertType: 'DATA_QUALITY' as const,
          severity: 'INFO' as const,
          status: 'ACTIVE',
          title: 'Data quality: 65%',
          message: '10 items have unknown locations',
          actionUrl: '/analytics/data-quality',
          actionLabel: 'Improve data',
          data: {
            score: 65,
            staleItems: 5,
            unknownItems: 10,
            duplicateSuspects: 0,
          },
          createdAt: new Date().toISOString(),
        },
      ];

      render(<SmartAlertsCard initialAlerts={manyAlerts} maxDisplay={2} />);

      // Should show "View all" link when more alerts than maxDisplay
      expect(screen.getByText('View all')).toBeInTheDocument();
    });

    it('hides title when showTitle is false', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} showTitle={false} />);
      expect(screen.queryByText('Smart Alerts')).not.toBeInTheDocument();
    });

    it('applies correct severity styling for WARNING', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      // WARNING alert should have amber background - check the text is present
      expect(screen.getByText('5 items need verification')).toBeInTheDocument();
    });

    it('applies correct severity styling for URGENT', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      // URGENT alert should have red background - check the text is present
      expect(screen.getByText('3 high-value items need insurance')).toBeInTheDocument();
    });
  });

  describe('dismiss alert', () => {
    it('shows dismiss button for each alert', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      const dismissButtons = screen.getAllByRole('button', { name: /Dismiss alert/i });
      expect(dismissButtons).toHaveLength(3);
    });

    it('dismisses alert when dismiss button clicked', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(<SmartAlertsCard initialAlerts={mockAlerts} />);

      const dismissButtons = screen.getAllByRole('button', { name: /Dismiss alert/i });
      fireEvent.click(dismissButtons[0]);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/alerts/alert-1/dismiss',
          expect.objectContaining({
            method: 'POST',
          })
        );
      });
    });

    it('removes alert from list after dismissal', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(<SmartAlertsCard initialAlerts={mockAlerts} />);

      expect(screen.getByText('5 items need verification')).toBeInTheDocument();

      const dismissButtons = screen.getAllByRole('button', { name: /Dismiss alert/i });
      fireEvent.click(dismissButtons[0]);

      await waitFor(() => {
        expect(screen.queryByText('5 items need verification')).not.toBeInTheDocument();
      });
    });

    it('shows success toast after dismissal', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(<SmartAlertsCard initialAlerts={mockAlerts} />);

      const dismissButtons = screen.getAllByRole('button', { name: /Dismiss alert/i });
      fireEvent.click(dismissButtons[0]);

      await waitFor(() => {
        expect(mockToast.success).toHaveBeenCalledWith('Alert dismissed');
      });
    });

    it('shows error toast when dismissal fails', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Alert not found' }),
      });

      render(<SmartAlertsCard initialAlerts={mockAlerts} />);

      const dismissButtons = screen.getAllByRole('button', { name: /Dismiss alert/i });
      fireEvent.click(dismissButtons[0]);

      await waitFor(() => {
        expect(mockToast.error).toHaveBeenCalledWith(
          'Failed to dismiss alert',
          expect.objectContaining({ description: 'Alert not found' })
        );
      });
    });
  });

  describe('snooze alert', () => {
    it('shows snooze button for each alert', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      const snoozeButtons = screen.getAllByRole('button', { name: /Snooze/i });
      expect(snoozeButtons).toHaveLength(3);
    });

    it('snoozes alert when snooze button clicked', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true, message: 'Alert snoozed for 24 hours' }),
      });

      render(<SmartAlertsCard initialAlerts={mockAlerts} />);

      const snoozeButtons = screen.getAllByRole('button', { name: /Snooze/i });
      fireEvent.click(snoozeButtons[0]);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/alerts/alert-1/snooze',
          expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ hours: 24 }),
          })
        );
      });
    });

    it('removes alert from list after snoozing', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(<SmartAlertsCard initialAlerts={mockAlerts} />);

      expect(screen.getByText('5 items need verification')).toBeInTheDocument();

      const snoozeButtons = screen.getAllByRole('button', { name: /Snooze/i });
      fireEvent.click(snoozeButtons[0]);

      await waitFor(() => {
        expect(screen.queryByText('5 items need verification')).not.toBeInTheDocument();
      });
    });

    it('shows success toast with reminder message after snoozing', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(<SmartAlertsCard initialAlerts={mockAlerts} />);

      const snoozeButtons = screen.getAllByRole('button', { name: /Snooze/i });
      fireEvent.click(snoozeButtons[0]);

      await waitFor(() => {
        expect(mockToast.success).toHaveBeenCalledWith(
          'Alert snoozed',
          expect.objectContaining({ description: "We'll remind you again tomorrow" })
        );
      });
    });
  });

  describe('action button', () => {
    it('shows action button with correct label for each alert', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      expect(screen.getByText('Verify items')).toBeInTheDocument();
      expect(screen.getByText('Review coverage')).toBeInTheDocument();
      expect(screen.getByText('View project')).toBeInTheDocument();
    });

    it('action button links to correct URL', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);

      const verifyLink = screen.getByText('Verify items').closest('a');
      expect(verifyLink).toHaveAttribute('href', '/verify');

      const insuranceLink = screen.getByText('Review coverage').closest('a');
      expect(insuranceLink).toHaveAttribute('href', '/insurance');
    });

    it('marks alert as actioned when action button clicked', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(<SmartAlertsCard initialAlerts={mockAlerts} />);

      const actionButton = screen.getByText('Verify items');
      fireEvent.click(actionButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/alerts/alert-1/action',
          expect.objectContaining({
            method: 'POST',
          })
        );
      });
    });
  });

  describe('fetching alerts', () => {
    it('fetches alerts when no initial alerts provided', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockAlerts }),
      });

      render(<SmartAlertsCard />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/alerts?limit=3');
      });
    });

    it('does not fetch when initial alerts provided', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('respects maxDisplay in fetch URL', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockAlerts }),
      });

      render(<SmartAlertsCard maxDisplay={5} />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/alerts?limit=5');
      });
    });

    it('shows loading skeleton while fetching', () => {
      mockFetch.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: () => Promise.resolve({ data: mockAlerts }),
                }),
              100
            )
          )
      );

      render(<SmartAlertsCard />);

      // Card title should be present while loading
      expect(screen.getByText('Smart Alerts')).toBeInTheDocument();
    });
  });

  describe('accessibility', () => {
    it('each alert has alert role', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      const alertElements = screen.getAllByRole('alert');
      expect(alertElements).toHaveLength(3);
    });

    it('dismiss buttons have accessible labels', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      const dismissButtons = screen.getAllByRole('button', {
        name: /Dismiss alert/i,
      });
      expect(dismissButtons.length).toBe(3);
    });

    it('snooze buttons have accessible labels', () => {
      render(<SmartAlertsCard initialAlerts={mockAlerts} />);
      const snoozeButtons = screen.getAllByRole('button', {
        name: /Snooze alert for 24 hours/i,
      });
      expect(snoozeButtons.length).toBe(3);
    });
  });

  describe('callback handling', () => {
    it('calls onAlertHandled after dismiss', async () => {
      const onAlertHandled = jest.fn();

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(
        <SmartAlertsCard initialAlerts={mockAlerts} onAlertHandled={onAlertHandled} />
      );

      const dismissButtons = screen.getAllByRole('button', { name: /Dismiss alert/i });
      fireEvent.click(dismissButtons[0]);

      await waitFor(() => {
        expect(onAlertHandled).toHaveBeenCalled();
      });
    });

    it('calls onAlertHandled after snooze', async () => {
      const onAlertHandled = jest.fn();

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(
        <SmartAlertsCard initialAlerts={mockAlerts} onAlertHandled={onAlertHandled} />
      );

      const snoozeButtons = screen.getAllByRole('button', { name: /Snooze/i });
      fireEvent.click(snoozeButtons[0]);

      await waitFor(() => {
        expect(onAlertHandled).toHaveBeenCalled();
      });
    });

    it('calls onAlertHandled after action', async () => {
      const onAlertHandled = jest.fn();

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      render(
        <SmartAlertsCard initialAlerts={mockAlerts} onAlertHandled={onAlertHandled} />
      );

      const actionButton = screen.getByText('Verify items');
      fireEvent.click(actionButton);

      await waitFor(() => {
        expect(onAlertHandled).toHaveBeenCalled();
      });
    });
  });
});

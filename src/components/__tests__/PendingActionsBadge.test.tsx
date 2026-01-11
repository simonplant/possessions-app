/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PendingActionsBadge } from '../PendingActionsBadge';

// Mock next/link
jest.mock('next/link', () => {
  return function MockLink({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
    [key: string]: unknown;
  }) {
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  };
});

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe('PendingActionsBadge', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('rendering', () => {
    it('renders nothing while loading', async () => {
      mockFetch.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: () => Promise.resolve({ count: 5 }),
                }),
              100
            )
          )
      );

      const { container } = render(<PendingActionsBadge />);

      // Initially renders nothing (loading state)
      expect(container.firstChild).toBeNull();
    });

    it('renders nothing when count is 0', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ count: 0 }),
      });

      const { container } = render(<PendingActionsBadge />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/pending-actions/count');
      });

      expect(container.firstChild).toBeNull();
    });

    it('renders badge when count > 0', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ count: 3 }),
      });

      render(<PendingActionsBadge />);

      await waitFor(() => {
        expect(screen.getByRole('link')).toBeInTheDocument();
      });

      expect(screen.getByText('3')).toBeInTheDocument();
    });

    it('shows 9+ when count > 9', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ count: 15 }),
      });

      render(<PendingActionsBadge />);

      await waitFor(() => {
        expect(screen.getByText('9+')).toBeInTheDocument();
      });
    });

    it('links to pending-actions page', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ count: 2 }),
      });

      render(<PendingActionsBadge />);

      await waitFor(() => {
        const link = screen.getByRole('link');
        expect(link).toHaveAttribute('href', '/pending-actions');
      });
    });
  });

  describe('accessibility', () => {
    it('has correct aria-label', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ count: 5 }),
      });

      render(<PendingActionsBadge />);

      await waitFor(() => {
        const link = screen.getByRole('link');
        expect(link).toHaveAttribute('aria-label', '5 pending agent actions');
      });
    });

    it('has accessible touch target (44px minimum)', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ count: 1 }),
      });

      render(<PendingActionsBadge />);

      await waitFor(() => {
        const link = screen.getByRole('link');
        expect(link).toHaveClass('min-h-[44px]');
        expect(link).toHaveClass('min-w-[44px]');
      });
    });
  });

  describe('error handling', () => {
    it('renders nothing on fetch error', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      const { container } = render(<PendingActionsBadge />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalled();
      });

      expect(container.firstChild).toBeNull();
    });

    it('renders nothing on non-ok response', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Unauthorized' }),
      });

      const { container } = render(<PendingActionsBadge />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalled();
      });

      expect(container.firstChild).toBeNull();
    });
  });

  describe('polling', () => {
    it('fetches count on mount', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ count: 1 }),
      });

      render(<PendingActionsBadge />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/pending-actions/count');
        expect(mockFetch).toHaveBeenCalledTimes(1);
      });
    });

    it('refreshes count every 60 seconds', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ count: 1 }),
      });

      render(<PendingActionsBadge />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledTimes(1);
      });

      // Advance timers by 60 seconds
      jest.advanceTimersByTime(60000);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('className prop', () => {
    it('applies custom className', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ count: 1 }),
      });

      render(<PendingActionsBadge className="custom-class" />);

      await waitFor(() => {
        const link = screen.getByRole('link');
        expect(link).toHaveClass('custom-class');
      });
    });
  });
});

/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import LoansPage from '../page';

// Mock next/navigation - not used but keeping for future expansion
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    refresh: jest.fn(),
  }),
}));

// Mock next/link
jest.mock('next/link', () => ({
  __esModule: true,
  default: function MockLink({
    children,
    href,
    className,
  }: {
    children: React.ReactNode;
    href: string;
    className?: string;
  }) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  },
}));

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

const mockLoanedItems = [
  {
    id: 'item-1',
    name: 'Camera',
    category: 'Electronics',
    images: ['https://example.com/camera.jpg'],
    loanedTo: 'John Smith',
    loanedDate: '2026-01-01',
    expectedReturnDate: '2026-02-01',
    currentBuilding: { id: 'b1', name: 'Home' },
    currentLocation: { id: 'l1', name: 'Living Room' },
  },
  {
    id: 'item-2',
    name: 'Drill',
    category: 'Tools',
    images: null,
    loanedTo: 'Alice Brown',
    loanedDate: '2025-12-15',
    expectedReturnDate: '2025-12-30',
    currentBuilding: { id: 'b1', name: 'Home' },
    currentLocation: null,
  },
  {
    id: 'item-3',
    name: 'Book',
    category: 'Books',
    images: [],
    loanedTo: 'Bob Wilson',
    loanedDate: '2026-01-05',
    expectedReturnDate: null,
    currentBuilding: null,
    currentLocation: null,
  },
];

describe('LoansPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Loading state', () => {
    it('shows skeleton loading state while fetching', async () => {
      mockFetch.mockImplementation(() => new Promise(() => {})); // Never resolves
      const { container } = render(<LoansPage />);

      // Check for skeleton elements by data-slot attribute
      const skeletons = container.querySelectorAll('[data-slot="skeleton"]');
      expect(skeletons.length).toBeGreaterThan(0);
    });
  });

  describe('Empty state', () => {
    it('shows empty state when no loaned items', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('No items on loan')).toBeInTheDocument();
      });

      expect(
        screen.getByText(
          "When you loan items to friends or family, they'll appear here for easy tracking."
        )
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Browse Items' })).toHaveAttribute(
        'href',
        '/items'
      );
    });

    it('shows 0 items count in empty state', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('0 items currently on loan')).toBeInTheDocument();
      });
    });
  });

  describe('Items list', () => {
    it('renders loaned items correctly', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockLoanedItems }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Camera')).toBeInTheDocument();
      });

      expect(screen.getByText('Drill')).toBeInTheDocument();
      expect(screen.getByText('Book')).toBeInTheDocument();
    });

    it('shows correct item count', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockLoanedItems }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('3 items currently on loan')).toBeInTheDocument();
      });
    });

    it('displays borrower name for each item', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockLoanedItems }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('John Smith')).toBeInTheDocument();
      });

      expect(screen.getByText('Alice Brown')).toBeInTheDocument();
      expect(screen.getByText('Bob Wilson')).toBeInTheDocument();
    });

    it('displays loan dates', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockLoanedItems }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('2026-01-01')).toBeInTheDocument();
      });

      expect(screen.getByText('2025-12-15')).toBeInTheDocument();
    });

    it('shows category when available', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockLoanedItems }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Electronics')).toBeInTheDocument();
      });

      expect(screen.getByText('Tools')).toBeInTheDocument();
    });

    it('links each item to its detail page', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockLoanedItems }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Camera')).toBeInTheDocument();
      });

      const cameraLink = screen.getByRole('link', { name: 'Camera' });
      expect(cameraLink).toHaveAttribute('href', '/items/item-1');
    });
  });

  describe('Overdue detection', () => {
    it('shows Overdue badge for overdue items', async () => {
      const overdueItem = {
        ...mockLoanedItems[0],
        expectedReturnDate: '2025-01-01', // Past date
      };
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [overdueItem] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Overdue')).toBeInTheDocument();
      });
    });

    it('shows On Loan badge for non-overdue items', async () => {
      const futureItem = {
        ...mockLoanedItems[0],
        expectedReturnDate: '2099-12-31', // Far future date
      };
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [futureItem] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('On Loan')).toBeInTheDocument();
      });
    });

    it('shows On Loan badge when no expected return date', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockLoanedItems[2]] }), // Book has no expectedReturnDate
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('On Loan')).toBeInTheDocument();
      });
    });
  });

  describe('Sorting', () => {
    it('shows sort controls when items exist', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockLoanedItems }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Sort by:')).toBeInTheDocument();
      });
    });

    it('hides sort controls when no items', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('No items on loan')).toBeInTheDocument();
      });

      expect(screen.queryByText('Sort by:')).not.toBeInTheDocument();
    });

    it('toggles sort direction when clicking direction button', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockLoanedItems }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Descending')).toBeInTheDocument();
      });

      const sortButton = screen.getByRole('button', { name: /sort/i });
      fireEvent.click(sortButton);

      expect(screen.getByText('Ascending')).toBeInTheDocument();
    });
  });

  describe('Return action', () => {
    it('shows Return button for each item', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockLoanedItems[0]] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /mark camera as returned/i })).toBeInTheDocument();
      });
    });

    it('calls return API when Return button is clicked', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ data: [mockLoanedItems[0]] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true }),
        });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Camera')).toBeInTheDocument();
      });

      const returnButton = screen.getByRole('button', { name: /mark camera as returned/i });
      fireEvent.click(returnButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/item-1/return', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
      });
    });

    it('removes item from list after successful return', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ data: [mockLoanedItems[0]] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true }),
        });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Camera')).toBeInTheDocument();
      });

      const returnButton = screen.getByRole('button', { name: /mark camera as returned/i });
      fireEvent.click(returnButton);

      await waitFor(() => {
        expect(screen.queryByText('Camera')).not.toBeInTheDocument();
      });
    });

    it('shows Returning... while processing', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ data: [mockLoanedItems[0]] }),
        })
        .mockImplementationOnce(() => new Promise(() => {})); // Never resolves

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Camera')).toBeInTheDocument();
      });

      const returnButton = screen.getByRole('button', { name: /mark camera as returned/i });
      fireEvent.click(returnButton);

      await waitFor(() => {
        expect(screen.getByText('Returning...')).toBeInTheDocument();
      });
    });
  });

  describe('Accessibility', () => {
    it('has proper list semantics', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockLoanedItems }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByRole('list', { name: 'Loaned items list' })).toBeInTheDocument();
      });

      const listItems = screen.getAllByRole('listitem');
      expect(listItems).toHaveLength(3);
    });

    it('has aria-label on Return buttons', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockLoanedItems[0]] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        const returnButton = screen.getByRole('button', { name: /mark camera as returned/i });
        expect(returnButton).toHaveAttribute('aria-label', 'Mark Camera as returned');
      });
    });

    it('has screen reader text for borrower info', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockLoanedItems[0]] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Loaned to:')).toHaveClass('sr-only');
      });
    });

    it('has minimum 44px touch targets on buttons', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockLoanedItems[0]] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        const returnButton = screen.getByRole('button', { name: /mark camera as returned/i });
        expect(returnButton).toHaveClass('min-h-[44px]', 'min-w-[44px]');
      });
    });

    it('has aria-label on sort select', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockLoanedItems }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        const sortTrigger = screen.getByRole('combobox', { name: 'Sort field' });
        expect(sortTrigger).toBeInTheDocument();
      });
    });
  });

  describe('Images', () => {
    it('shows thumbnail when image is available', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockLoanedItems[0]] }),
      });

      const { container } = render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Camera')).toBeInTheDocument();
      });

      // Query img element directly since thumbnail container is aria-hidden
      const img = container.querySelector('img');
      expect(img).toHaveAttribute('src', 'https://example.com/camera.jpg');
    });

    it('shows placeholder when no images', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockLoanedItems[1]] }), // Drill has null images
      });

      const { container } = render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Drill')).toBeInTheDocument();
      });

      // Should not have an img element
      const img = container.querySelector('img');
      expect(img).not.toBeInTheDocument();
    });
  });

  describe('Navigation', () => {
    it('has View All Items link', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        const link = screen.getByRole('link', { name: 'View All Items' });
        expect(link).toHaveAttribute('href', '/items');
      });
    });

    it('has View button for each item', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockLoanedItems[0]] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        const viewButton = screen.getByRole('link', { name: 'View' });
        expect(viewButton).toHaveAttribute('href', '/items/item-1');
      });
    });
  });

  describe('Error handling', () => {
    it('shows empty list on fetch error', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('No items on loan')).toBeInTheDocument();
      });
    });

    it('shows empty list on non-ok response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: 'Unauthorized' }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('No items on loan')).toBeInTheDocument();
      });
    });
  });

  describe('Expected return date display', () => {
    it('shows expected return date when set', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockLoanedItems[0]] }),
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Due: 2026-02-01')).toBeInTheDocument();
      });
    });

    it('does not show due date when not set', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockLoanedItems[2]] }), // Book has no expectedReturnDate
      });

      render(<LoansPage />);

      await waitFor(() => {
        expect(screen.getByText('Book')).toBeInTheDocument();
      });

      expect(screen.queryByText(/Due:/)).not.toBeInTheDocument();
    });
  });
});

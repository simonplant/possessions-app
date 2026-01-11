/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { ReconciliationQueue } from '../ReconciliationQueue';

// Mock fetch API
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock next/navigation
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    refresh: mockRefresh,
  }),
}));

// Mock LocationPicker component to simplify testing
jest.mock('@/components/LocationPicker', () => ({
  LocationPicker: ({ open, onChange, onOpenChange }: {
    open: boolean;
    onChange: (location: { property: { id: string; name: string }; location: { id: string; name: string } }) => void;
    onOpenChange: (open: boolean) => void;
  }) => {

    if (!open) return null;
    return (
      <div data-testid="location-picker-dialog" role="dialog">
        <h2>Select Location</h2>
        <button
          onClick={() => {
            onChange({
              property: { id: 'prop-1', name: 'Home' },
              location: { id: 'loc-1', name: 'Kitchen' },
            });
          }}
          data-testid="select-kitchen"
        >
          Select Kitchen
        </button>
        <button
          onClick={() => onOpenChange(false)}
          data-testid="close-picker"
        >
          Cancel
        </button>
      </div>
    );
  },
}));

// Sample reconciliation items
const mockReconciliationItems = [
  {
    id: 'item-1',
    name: 'Lost Camera',
    category: 'Electronics',
    images: ['https://example.com/camera.jpg'],
    state: 'UNKNOWN',
    value: '250.00',
    createdAt: new Date('2025-06-01'),
    currentBuildingId: null,
    currentLocationId: null,
  },
  {
    id: 'item-2',
    name: 'Hiking Boots',
    category: 'Outdoor',
    images: null,
    state: 'ACTIVE',
    value: '150.00',
    createdAt: new Date('2025-09-01'),
    currentBuildingId: null,
    currentLocationId: null,
  },
  {
    id: 'item-3',
    name: 'Vintage Watch',
    category: 'Accessories',
    images: ['https://example.com/watch.jpg'],
    state: 'UNKNOWN',
    value: null,
    createdAt: new Date('2025-11-01'),
    currentBuildingId: null,
    currentLocationId: null,
  },
];

// Setup fetch mock
const setupFetchMock = () => {
  mockFetch.mockImplementation((url: string, options?: RequestInit) => {
    // Reconcile endpoint
    if (url === '/api/items/reconcile' && options?.method === 'POST') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: { success: true }, message: 'Location assigned' }),
      });
    }

    // Skip endpoint
    if (url === '/api/items/reconcile/skip' && options?.method === 'POST') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: { success: true }, message: 'Item skipped' }),
      });
    }

    return Promise.resolve({ ok: false, status: 404 });
  });
};

describe('ReconciliationQueue', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupFetchMock();
  });

  describe('Rendering', () => {
    it('renders item photo prominently for visual recognition', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const image = screen.getByAltText('Lost Camera');
      expect(image).toBeInTheDocument();
      expect(image).toHaveClass('h-full', 'w-full', 'object-cover');
    });

    it('renders placeholder icon when no image is available', () => {
      render(<ReconciliationQueue items={[mockReconciliationItems[1]]} totalCount={1} />);

      expect(screen.getByText('📦')).toBeInTheDocument();
    });

    it('renders item name and category', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      expect(screen.getByText('Lost Camera')).toBeInTheDocument();
      expect(screen.getByText('Electronics')).toBeInTheDocument();
    });

    it('displays unknown location status indicator', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      expect(screen.getByText('Location Unknown')).toBeInTheDocument();
      expect(screen.getByText('This item was marked as location unknown')).toBeInTheDocument();
    });

    it('displays value when present', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      expect(screen.getByText(/Value: \$250.00/)).toBeInTheDocument();
    });
  });

  describe('Progress Indicator', () => {
    it('displays progress counter showing reconciled vs total unknown items', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={10} />);

      expect(screen.getByText('Item 1 of 3')).toBeInTheDocument();
      expect(screen.getByText('3 remaining')).toBeInTheDocument();
    });

    it('displays reconciled count for session', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      expect(screen.getByText('0 reconciled this session')).toBeInTheDocument();
    });

    it('has progress bar with correct ARIA attributes', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveAttribute('aria-valuenow', '0');
      expect(progressBar).toHaveAttribute('aria-valuemax', '3');
    });

    it('announces progress updates for screen readers', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const progressSection = screen.getByRole('status');
      expect(progressSection).toHaveAttribute('aria-live', 'polite');
    });
  });

  describe('View Mode Toggle', () => {
    it('renders Single Item mode button', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const singleButton = screen.getByRole('button', { name: /single item/i });
      expect(singleButton).toBeInTheDocument();
    });

    it('renders Bulk Select mode button', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const bulkButton = screen.getByRole('button', { name: /bulk select/i });
      expect(bulkButton).toBeInTheDocument();
    });

    it('defaults to single mode', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const singleButton = screen.getByRole('button', { name: /single item/i });
      expect(singleButton).toHaveAttribute('aria-pressed', 'true');
    });

    it('toggles to bulk mode when Bulk Select is clicked', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const bulkButton = screen.getByRole('button', { name: /bulk select/i });
      await user.click(bulkButton);

      // Should show bulk selection controls
      expect(screen.getByRole('button', { name: /^select all items$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^deselect all items$/i })).toBeInTheDocument();
    });
  });

  describe('Single Item Mode Actions', () => {
    it('renders Assign Location button', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const assignButton = screen.getByRole('button', { name: /assign location/i });
      expect(assignButton).toBeInTheDocument();
    });

    it('renders Skip button', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const skipButton = screen.getByRole('button', { name: /skip this item/i });
      expect(skipButton).toBeInTheDocument();
    });

    it('opens location picker when Assign Location is clicked', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const assignButton = screen.getByRole('button', { name: /assign location/i });
      await user.click(assignButton);

      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
        expect(screen.getByText('Select Location')).toBeInTheDocument();
      });
    });

    it('calls reconcile API when location is selected', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      // Click Assign Location
      await user.click(screen.getByRole('button', { name: /assign location/i }));

      // Wait for location picker
      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });

      // Click select kitchen button in mock
      await user.click(screen.getByTestId('select-kitchen'));

      // API should be called
      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/items/reconcile',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('"itemIds":["item-1"]'),
          })
        );
      });
    });

    it('advances to next item after successful assignment', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      // Click Assign Location
      await user.click(screen.getByRole('button', { name: /assign location/i }));

      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('select-kitchen'));

      // Should advance to next item
      await waitFor(() => {
        expect(screen.getByText('Hiking Boots')).toBeInTheDocument();
        expect(screen.getByText('Item 2 of 3')).toBeInTheDocument();
      });
    });

    it('increments reconciled count after successful assignment', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /assign location/i }));

      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('select-kitchen'));

      await waitFor(() => {
        expect(screen.getByText('1 reconciled this session')).toBeInTheDocument();
      });
    });

    it('calls skip API when Skip is clicked', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const skipButton = screen.getByRole('button', { name: /skip this item/i });
      await user.click(skipButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/items/reconcile/skip',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('"itemId":"item-1"'),
          })
        );
      });
    });

    it('advances to next item after skip', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /skip this item/i }));

      await waitFor(() => {
        expect(screen.getByText('Hiking Boots')).toBeInTheDocument();
      });
    });
  });

  describe('Bulk Mode Actions', () => {
    it('renders item grid in bulk mode', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /bulk select/i }));

      // Should show listbox
      expect(screen.getByRole('listbox', { name: /items to reconcile/i })).toBeInTheDocument();
    });

    it('shows selected count when items are selected', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /bulk select/i }));

      // Click on an item to select
      const options = screen.getAllByRole('option');
      await user.click(options[0]);

      expect(screen.getByText('1 selected')).toBeInTheDocument();
    });

    it('selects all items when Select All is clicked', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /bulk select/i }));
      await user.click(screen.getByRole('button', { name: /^select all items$/i }));

      expect(screen.getByText('3 selected')).toBeInTheDocument();
    });

    it('deselects all items when Deselect All is clicked', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /bulk select/i }));
      await user.click(screen.getByRole('button', { name: /^select all items$/i }));
      await user.click(screen.getByRole('button', { name: /^deselect all items$/i }));

      expect(screen.getByText('0 selected')).toBeInTheDocument();
    });

    it('bulk assign button is disabled when no items selected', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /bulk select/i }));

      const assignButton = screen.getByRole('button', { name: /assign location to 0 selected/i });
      expect(assignButton).toBeDisabled();
    });

    it('bulk assign calls API with all selected items', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /bulk select/i }));
      await user.click(screen.getByRole('button', { name: /^select all items$/i }));

      const assignButton = screen.getByRole('button', { name: /assign location to 3 selected/i });
      await user.click(assignButton);

      // Location picker should open
      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('select-kitchen'));

      // API should be called with all items
      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/items/reconcile',
          expect.objectContaining({
            method: 'POST',
          })
        );
        // Verify the call includes all item IDs
        const call = mockFetch.mock.calls.find(
          (c: [string, RequestInit?]) => c[0] === '/api/items/reconcile' && c[1]?.method === 'POST'
        );
        const body = JSON.parse(call[1].body as string);
        expect(body.itemIds).toContain('item-1');
        expect(body.itemIds).toContain('item-2');
        expect(body.itemIds).toContain('item-3');
      });
    });
  });

  describe('Session Complete', () => {
    it('shows completion message when all items processed', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={[mockReconciliationItems[0]]} totalCount={1} />);

      await user.click(screen.getByRole('button', { name: /assign location/i }));

      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('select-kitchen'));

      await waitFor(() => {
        expect(screen.getByText('Session Complete!')).toBeInTheDocument();
        expect(screen.getByText(/You reconciled 1 item in this session/)).toBeInTheDocument();
      });
    });

    it('renders Check for More Items button on completion', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={[mockReconciliationItems[0]]} totalCount={1} />);

      await user.click(screen.getByRole('button', { name: /assign location/i }));

      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('select-kitchen'));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /check for more items/i })).toBeInTheDocument();
      });
    });

    it('calls router.refresh when Check for More Items clicked', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={[mockReconciliationItems[0]]} totalCount={1} />);

      await user.click(screen.getByRole('button', { name: /assign location/i }));

      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('select-kitchen'));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /check for more items/i })).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /check for more items/i }));

      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  describe('Button States', () => {
    it('disables buttons during processing', async () => {
      const user = userEvent.setup();

      // Make the fetch hang
      mockFetch.mockImplementation(() => new Promise(() => {}));

      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const skipButton = screen.getByRole('button', { name: /skip this item/i });
      await user.click(skipButton);

      // Buttons should be disabled while processing
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /skip this item/i })).toBeDisabled();
        expect(screen.getByRole('button', { name: /assign location/i })).toBeDisabled();
      });
    });

    it('buttons have minimum 44px touch target', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const assignButton = screen.getByRole('button', { name: /assign location/i });
      const skipButton = screen.getByRole('button', { name: /skip this item/i });

      expect(assignButton).toHaveClass('min-h-[44px]');
      expect(skipButton).toHaveClass('min-h-[44px]');
    });
  });

  describe('Error Handling', () => {
    it('handles reconcile API error gracefully', async () => {
      const user = userEvent.setup();

      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/items/reconcile') {
          return Promise.resolve({
            ok: false,
            status: 500,
            json: () => Promise.resolve({ error: 'Server error' }),
          });
        }
        return Promise.resolve({ ok: false });
      });

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /assign location/i }));

      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });

      await user.click(screen.getByTestId('select-kitchen'));

      // Buttons should be re-enabled after error
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /assign location/i })).not.toBeDisabled();
      });

      consoleSpy.mockRestore();
    });

    it('stays on current item after error', async () => {
      const user = userEvent.setup();

      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/items/reconcile/skip') {
          return Promise.resolve({
            ok: false,
            status: 500,
          });
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      });

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const skipButton = screen.getByRole('button', { name: /skip this item/i });
      await user.click(skipButton);

      await waitFor(() => {
        // Should still be on item 1
        expect(screen.getByText('Item 1 of 3')).toBeInTheDocument();
        expect(screen.getByText('Lost Camera')).toBeInTheDocument();
      });

      consoleSpy.mockRestore();
    });
  });

  describe('Empty State', () => {
    it('shows completion message when no items provided', () => {
      render(<ReconciliationQueue items={[]} totalCount={0} />);

      expect(screen.getByText('Session Complete!')).toBeInTheDocument();
      expect(screen.getByText(/You reconciled 0 items in this session/)).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has accessible progress indicator', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={10} />);

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveAttribute(
        'aria-label',
        'Progress: 0 of 10 items reconciled'
      );
    });

    it('bulk mode has accessible item grid', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /bulk select/i }));

      const listbox = screen.getByRole('listbox', { name: /items to reconcile/i });
      expect(listbox).toBeInTheDocument();
      expect(listbox).toHaveAttribute('aria-multiselectable', 'true');
    });

    it('mode toggle buttons have aria-pressed state', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const singleButton = screen.getByRole('button', { name: /single item/i });
      const bulkButton = screen.getByRole('button', { name: /bulk select/i });

      expect(singleButton).toHaveAttribute('aria-pressed', 'true');
      expect(bulkButton).toHaveAttribute('aria-pressed', 'false');
    });
  });

  describe('Responsive Design', () => {
    it('renders with responsive classes', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      await user.click(screen.getByRole('button', { name: /bulk select/i }));

      const grid = screen.getByRole('listbox', { name: /items to reconcile/i });
      expect(grid).toHaveClass('grid-cols-2', 'md:grid-cols-3', 'lg:grid-cols-4');
    });
  });

  describe('Reconciliation Session Performance', () => {
    it('can process items quickly in single mode', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      // Process first item
      await user.click(screen.getByRole('button', { name: /assign location/i }));
      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });
      await user.click(screen.getByTestId('select-kitchen'));

      await waitFor(() => {
        expect(screen.getByText('1 reconciled this session')).toBeInTheDocument();
      });

      // Process second item
      await user.click(screen.getByRole('button', { name: /assign location/i }));
      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });
      await user.click(screen.getByTestId('select-kitchen'));

      await waitFor(() => {
        expect(screen.getByText('2 reconciled this session')).toBeInTheDocument();
      });

      // Process third item
      await user.click(screen.getByRole('button', { name: /assign location/i }));
      await waitFor(() => {
        expect(screen.getByTestId('location-picker-dialog')).toBeInTheDocument();
      });
      await user.click(screen.getByTestId('select-kitchen'));

      await waitFor(() => {
        expect(screen.getByText('Session Complete!')).toBeInTheDocument();
        expect(screen.getByText(/You reconciled 3 items in this session/)).toBeInTheDocument();
      });
    });
  });

  describe('Swipe Gestures', () => {
    it('displays swipe hint text in single item mode', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      expect(screen.getByText(/swipe left to skip/i)).toBeInTheDocument();
      expect(screen.getByText(/swipe right to assign/i)).toBeInTheDocument();
    });

    it('displays swipe direction indicators', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      // The chevron icons should be present as visual indicators
      const card = screen.getByRole('article', { name: /item card/i });
      expect(card).toBeInTheDocument();
    });

    it('item card has proper accessibility label for swipe instructions', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const card = screen.getByRole('article', { name: /swipe right to assign location, swipe left to skip/i });
      expect(card).toBeInTheDocument();
    });

    it('card has touch event handlers attached', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const card = screen.getByRole('article', { name: /item card/i });

      // Card should have touch handlers - verify by checking it renders correctly
      // Touch events are handled via React's event system with the swipe hook
      expect(card).toBeInTheDocument();
      expect(card).toHaveClass('touch-pan-y');
    });

    it('card has visual swipe styling classes', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      const card = screen.getByRole('article', { name: /item card/i });

      // Check for transition class for smooth animations
      expect(card).toHaveClass('transition-transform');
    });

    it('does not show swipe hints in bulk mode', async () => {
      const user = userEvent.setup();
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      // Switch to bulk mode
      await user.click(screen.getByRole('button', { name: /bulk select/i }));

      // Swipe hints should not be visible
      expect(screen.queryByText(/swipe left to skip/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/swipe right to assign/i)).not.toBeInTheDocument();
    });

    it('swipe right indicator shows assign prompt with chevron', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      // The hint text includes the right chevron indicator
      const rightHint = screen.getByText(/swipe right to assign/i);
      expect(rightHint).toBeInTheDocument();
    });

    it('swipe left indicator shows skip prompt with chevron', () => {
      render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      // The hint text includes the left chevron indicator
      const leftHint = screen.getByText(/swipe left to skip/i);
      expect(leftHint).toBeInTheDocument();
    });

    it('has swipe direction indicator elements positioned correctly', () => {
      const { container } = render(<ReconciliationQueue items={mockReconciliationItems} totalCount={3} />);

      // Check for left and right indicator containers
      const leftIndicator = container.querySelector('.absolute.inset-y-0.left-0');
      const rightIndicator = container.querySelector('.absolute.inset-y-0.right-0');

      expect(leftIndicator).toBeInTheDocument();
      expect(rightIndicator).toBeInTheDocument();
    });
  });
});

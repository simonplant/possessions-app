/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { MergeDuplicatesModal } from '../MergeDuplicatesModal';
import type { DuplicatePair } from '@/services/duplicate-detection';

// Mock fetch API
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Sample duplicate pair for testing
const mockPair: DuplicatePair = {
  item1: {
    id: 'item-1',
    name: 'Blue Backpack',
    category: 'Accessories',
    images: ['https://example.com/img1.jpg'],
    value: '50',
    state: 'ACTIVE',
    currentBuildingId: 'building-1',
    currentLocationId: 'location-1',
    createdAt: new Date('2026-01-01'),
  },
  item2: {
    id: 'item-2',
    name: 'Blue Backpak',
    category: 'Bags',
    images: ['https://example.com/img2.jpg', 'https://example.com/img2b.jpg'],
    value: '55',
    state: 'ACTIVE',
    currentBuildingId: 'building-2',
    currentLocationId: 'location-2',
    createdAt: new Date('2026-01-05'),
  },
  confidence: 85,
  reasons: [
    {
      type: 'name_similarity',
      description: 'High name similarity (92%): "Blue Backpack" vs "Blue Backpak"',
      score: 85,
    },
  ],
};

describe('MergeDuplicatesModal', () => {
  const user = userEvent.setup();
  const mockOnMerge = jest.fn();
  const mockOnDismiss = jest.fn();
  const mockOnOpenChange = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: { survivingItemId: 'item-1', deletedItemId: 'item-2' },
          message: 'Items merged successfully',
        }),
    });
  });

  describe('rendering', () => {
    it('renders nothing when pair is null', () => {
      const { container } = render(
        <MergeDuplicatesModal
          pair={null}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );
      expect(container).toBeEmptyDOMElement();
    });

    it('renders dialog when open and pair provided', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('Review Duplicate Items')).toBeInTheDocument();
    });

    it('displays both items side by side', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByText('Item 1 (will survive)')).toBeInTheDocument();
      expect(screen.getByText('Item 2 (will be merged)')).toBeInTheDocument();
      // Names appear in ItemCard and FieldComparison, so use getAllByText
      expect(screen.getAllByText('Blue Backpack').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Blue Backpak').length).toBeGreaterThanOrEqual(1);
    });

    it('displays confidence badge', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByText('85% match confidence')).toBeInTheDocument();
    });

    it('displays match reasons', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByText(/High name similarity/)).toBeInTheDocument();
    });

    it('displays history preservation notice', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByText(/History will be preserved/)).toBeInTheDocument();
    });
  });

  describe('field comparisons', () => {
    it('displays field comparison for Name', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByText('Name')).toBeInTheDocument();
    });

    it('displays field comparison for Category', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByText('Category')).toBeInTheDocument();
      // Category appears twice: in ItemCard preview and in FieldComparison
      expect(screen.getAllByText('Accessories').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Bags').length).toBeGreaterThanOrEqual(1);
    });

    it('displays field comparison for Value', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByText('Value')).toBeInTheDocument();
      // $50 appears in field comparison and merged preview
      expect(screen.getAllByText('$50').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('$55')).toBeInTheDocument();
    });

    it('displays field comparison for Images with both option', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByText('Images')).toBeInTheDocument();
      expect(screen.getByText('1 photo(s)')).toBeInTheDocument();
      expect(screen.getByText('2 photo(s)')).toBeInTheDocument();
      expect(screen.getByText('Keep both')).toBeInTheDocument();
    });

    it('marks different fields with Different badge', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      // Category is different (Accessories vs Bags)
      const differentBadges = screen.getAllByText('Different');
      expect(differentBadges.length).toBeGreaterThan(0);
    });
  });

  describe('field selection', () => {
    it('allows selecting item2 value for a field', async () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      // Click on $55 to select item2's value
      const valueButton = screen.getByLabelText('Select Value from item 2');
      await user.click(valueButton);

      // Check mark should appear
      expect(valueButton).toHaveAttribute('aria-pressed', 'true');
    });

    it('allows selecting both for images', async () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      const keepBothButton = screen.getByLabelText('Keep both values for Images');
      await user.click(keepBothButton);

      expect(keepBothButton).toHaveAttribute('aria-pressed', 'true');
    });
  });

  describe('merge action', () => {
    it('calls API and onMerge when Merge Items is clicked', async () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      await user.click(screen.getByRole('button', { name: /Merge these items/i }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/data-quality/duplicates/merge',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('item-1'),
          })
        );
      });

      await waitFor(() => {
        expect(mockOnMerge).toHaveBeenCalledWith({
          survivingItemId: 'item-1',
          deletedItemId: 'item-2',
        });
      });
    });

    it('shows loading state during merge', async () => {
      // Delay the response
      mockFetch.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: () =>
                    Promise.resolve({
                      data: { survivingItemId: 'item-1', deletedItemId: 'item-2' },
                    }),
                }),
              100
            )
          )
      );

      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      await user.click(screen.getByRole('button', { name: /Merge these items/i }));

      expect(screen.getByText('Merging...')).toBeInTheDocument();
    });

    it('displays error message on merge failure', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ error: 'Item not found' }),
      });

      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      await user.click(screen.getByRole('button', { name: /Merge these items/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Item not found');
      });
    });
  });

  describe('dismiss action', () => {
    it('calls API and onDismiss when Not Duplicates is clicked', async () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      await user.click(
        screen.getByRole('button', { name: /Not duplicates - dismiss this pair/i })
      );

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/data-quality/duplicates/dismiss',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('item-1'),
          })
        );
      });

      await waitFor(() => {
        expect(mockOnDismiss).toHaveBeenCalledWith('item-1', 'item-2');
      });
    });
  });

  describe('cancel action', () => {
    it('calls onOpenChange(false) when Cancel is clicked', async () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(mockOnOpenChange).toHaveBeenCalledWith(false);
    });
  });

  describe('accessibility', () => {
    it('has accessible dialog title', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByRole('heading', { name: 'Review Duplicate Items' })).toBeInTheDocument();
    });

    it('has minimum touch targets on buttons', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      const mergeButton = screen.getByRole('button', { name: /Merge these items/i });
      expect(mergeButton).toHaveClass('min-h-[44px]');
    });

    it('has aria-live region for errors', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ error: 'Merge failed' }),
      });

      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      await user.click(screen.getByRole('button', { name: /Merge these items/i }));

      await waitFor(() => {
        const alert = screen.getByRole('alert');
        expect(alert).toHaveAttribute('aria-live', 'polite');
      });
    });
  });

  describe('merged preview', () => {
    it('displays merged preview section', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByText('Merged Result Preview')).toBeInTheDocument();
    });

    it('shows item1 values by default in preview', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      // Preview should show item1's name by default
      const previewRegion = screen.getByRole('region', { name: 'Merged item preview' });
      expect(previewRegion).toHaveTextContent('Blue Backpack');
      expect(previewRegion).toHaveTextContent('Accessories');
      expect(previewRegion).toHaveTextContent('$50');
    });

    it('updates preview when selection changes', async () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      // Select item2's name
      await user.click(screen.getByLabelText('Select Name from item 2'));

      // Preview should now show item2's name
      const previewRegion = screen.getByRole('region', { name: 'Merged item preview' });
      expect(previewRegion).toHaveTextContent('Blue Backpak');
    });

    it('shows combined image count when both is selected', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      // Images default to 'both'
      const previewRegion = screen.getByRole('region', { name: 'Merged item preview' });
      // item1 has 1 photo, item2 has 2 photos = 3 total
      expect(previewRegion).toHaveTextContent('3 photo(s)');
    });

    it('updates image count when selection changes to single item', async () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      // Select only item1's images
      await user.click(screen.getByLabelText('Select Images from item 1'));

      const previewRegion = screen.getByRole('region', { name: 'Merged item preview' });
      expect(previewRegion).toHaveTextContent('1 photo(s)');
    });

    it('has accessible region role', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      expect(screen.getByRole('region', { name: 'Merged item preview' })).toBeInTheDocument();
    });
  });

  describe('screen reader announcements', () => {
    it('has aria-live region for selection changes', () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      const statusRegion = screen.getByRole('status');
      expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    });

    it('announces selection changes for screen readers', async () => {
      render(
        <MergeDuplicatesModal
          pair={mockPair}
          open={true}
          onOpenChange={mockOnOpenChange}
          onMerge={mockOnMerge}
          onDismiss={mockOnDismiss}
        />
      );

      // Select item2's category
      await user.click(screen.getByLabelText('Select Category from item 2'));

      const statusRegion = screen.getByRole('status');
      expect(statusRegion).toHaveTextContent(/category.*Item 2/i);
    });
  });
});

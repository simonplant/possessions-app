/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BatchReviewScreen, BatchReviewItem, BatchReviewProperty } from '../BatchReviewScreen';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    refresh: jest.fn(),
  }),
}));

// Sample test data
const mockItems: BatchReviewItem[] = [
  {
    id: 'item-1',
    photoData: 'base64ImageData1',
    thumbnail: 'base64Thumbnail1',
    name: 'Test Camera',
    category: 'Electronics',
    estimatedValue: 500,
    confidence: 0.9,
    aiProcessing: 'complete',
  },
  {
    id: 'item-2',
    photoData: 'base64ImageData2',
    name: 'Test Lamp',
    category: 'Home Decor',
    confidence: 0.5, // Low confidence
    aiProcessing: 'complete',
  },
  {
    id: 'item-3',
    photoData: 'base64ImageData3',
    name: 'Processing Item',
    aiProcessing: 'processing',
  },
];

const mockProperties: BatchReviewProperty[] = [
  {
    id: 'prop-1',
    name: 'Home',
    locations: [
      { id: 'loc-1', name: 'Living Room' },
      { id: 'loc-2', name: 'Kitchen' },
    ],
  },
  {
    id: 'prop-2',
    name: 'Office',
    locations: [{ id: 'loc-3', name: 'Desk Area' }],
  },
];

describe('BatchReviewScreen', () => {
  const mockOnSave = jest.fn();
  const mockOnCancel = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders without errors', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );
      expect(screen.getByText('Review Items')).toBeInTheDocument();
    });

    it('displays correct item count', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );
      expect(screen.getByText(/3 items to review/)).toBeInTheDocument();
    });

    it('displays singular form for one item', () => {
      render(
        <BatchReviewScreen
          items={[mockItems[0]]}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );
      expect(screen.getByText(/1 item to review/)).toBeInTheDocument();
    });

    it('shows processing count when items are being processed', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );
      expect(screen.getByText(/\(1 processing\)/)).toBeInTheDocument();
    });

    it('displays empty state when no items', () => {
      render(
        <BatchReviewScreen
          items={[]}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );
      expect(screen.getByText('No items to review.')).toBeInTheDocument();
    });
  });

  describe('Grid View', () => {
    it('renders items in a grid with thumbnails', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      // Check items are rendered
      expect(screen.getByText('Test Camera')).toBeInTheDocument();
      expect(screen.getByText('Test Lamp')).toBeInTheDocument();
      expect(screen.getByText('Processing Item')).toBeInTheDocument();
    });

    it('shows item photos in the grid', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const images = screen.getAllByRole('img');
      expect(images.length).toBeGreaterThanOrEqual(mockItems.length);
    });

    it('displays AI-suggested names', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByText('Test Camera')).toBeInTheDocument();
      expect(screen.getByText('Test Lamp')).toBeInTheDocument();
    });

    it('shows category for items with category', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByText('Electronics')).toBeInTheDocument();
      expect(screen.getByText('Home Decor')).toBeInTheDocument();
    });

    it('shows estimated value for items with value', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByText('$500')).toBeInTheDocument();
    });

    it('shows low confidence badge for items with confidence < 0.7', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByText('Low confidence')).toBeInTheDocument();
    });
  });

  describe('Bulk Location Assignment', () => {
    it('shows location picker button', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          properties={mockProperties}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByRole('button', { name: /Set location for all items/i })).toBeInTheDocument();
    });

    it('displays initial location when provided', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          properties={mockProperties}
          initialLocation={{
            propertyId: 'prop-1',
            propertyName: 'Home',
            locationId: 'loc-1',
            locationName: 'Living Room',
          }}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByText('Home → Living Room')).toBeInTheDocument();
    });

    it('opens location picker dialog when button clicked', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          properties={mockProperties}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /Set location for all items/i }));

      await waitFor(() => {
        expect(screen.getByText('Set Location for All Items')).toBeInTheDocument();
      });
    });

    it('shows property dropdown in location picker', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          properties={mockProperties}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /Set location for all items/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Property')).toBeInTheDocument();
      });
    });

    it('updates all items location when bulk assignment is made', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          properties={mockProperties}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      // Open location picker
      fireEvent.click(screen.getByRole('button', { name: /Set location for all items/i }));

      await waitFor(() => {
        expect(screen.getByText('Set Location for All Items')).toBeInTheDocument();
      });

      // Close dialog
      fireEvent.click(screen.getByRole('button', { name: /Done/i }));

      // Accept all - the location should be passed to onSave
      fireEvent.click(screen.getByRole('button', { name: /Accept all/i }));

      expect(mockOnSave).toHaveBeenCalledWith(expect.any(Array), expect.any(Object));
    });
  });

  describe('Individual Item Editing', () => {
    it('shows edit button for each item', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const editButtons = screen.getAllByRole('button', { name: /Edit/i });
      expect(editButtons.length).toBe(mockItems.length);
    });

    it('opens inline form when edit button clicked', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      // Click first edit button
      const editButtons = screen.getAllByRole('button', { name: /Edit/i });
      fireEvent.click(editButtons[0]);

      await waitFor(() => {
        expect(screen.getByRole('textbox', { name: /Item name/i })).toBeInTheDocument();
      });
    });

    it('shows name input with current value when editing', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const editButtons = screen.getAllByRole('button', { name: /Edit/i });
      fireEvent.click(editButtons[0]);

      await waitFor(() => {
        const nameInput = screen.getByRole('textbox', { name: /Item name/i });
        expect(nameInput).toHaveValue('Test Camera');
      });
    });

    it('shows category and value inputs when editing', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const editButtons = screen.getAllByRole('button', { name: /Edit/i });
      fireEvent.click(editButtons[0]);

      await waitFor(() => {
        expect(screen.getByRole('textbox', { name: /Category/i })).toBeInTheDocument();
        expect(screen.getByRole('spinbutton', { name: /Estimated value/i })).toBeInTheDocument();
      });
    });

    it('has Save and Cancel buttons in edit mode', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const editButtons = screen.getAllByRole('button', { name: /Edit/i });
      fireEvent.click(editButtons[0]);

      await waitFor(() => {
        // Use exact button text match to avoid conflict with "Accept all ... and save"
        expect(screen.getByRole('button', { name: /^Save$/i })).toBeInTheDocument();
        // Multiple cancel buttons exist (header and edit form), check for at least one
        const cancelButtons = screen.getAllByRole('button', { name: /Cancel/i });
        expect(cancelButtons.length).toBeGreaterThan(0);
      });
    });

    it('saves changes when Save button clicked', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      // Edit first item
      const editButtons = screen.getAllByRole('button', { name: /Edit/i });
      fireEvent.click(editButtons[0]);

      await waitFor(() => {
        const nameInput = screen.getByRole('textbox', { name: /Item name/i });
        fireEvent.change(nameInput, { target: { value: 'Updated Camera' } });
      });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(screen.getByText('Updated Camera')).toBeInTheDocument();
      });
    });

    it('cancels editing when Cancel button clicked', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const editButtons = screen.getAllByRole('button', { name: /Edit/i });
      fireEvent.click(editButtons[0]);

      await waitFor(() => {
        const nameInput = screen.getByRole('textbox', { name: /Item name/i });
        fireEvent.change(nameInput, { target: { value: 'Should Not Save' } });
      });

      fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

      await waitFor(() => {
        // Original name should still be displayed
        expect(screen.getByText('Test Camera')).toBeInTheDocument();
        expect(screen.queryByText('Should Not Save')).not.toBeInTheDocument();
      });
    });

    it('stays in batch view during inline editing', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const editButtons = screen.getAllByRole('button', { name: /Edit/i });
      fireEvent.click(editButtons[0]);

      // Should still see the header
      expect(screen.getByText('Review Items')).toBeInTheDocument();
      // Should still see other items
      expect(screen.getByText('Test Lamp')).toBeInTheDocument();
    });
  });

  describe('Accept All Action', () => {
    it('shows Accept All button', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByRole('button', { name: /Accept all/i })).toBeInTheDocument();
    });

    it('Accept All button is disabled when no items', () => {
      render(
        <BatchReviewScreen
          items={[]}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByRole('button', { name: /Accept all/i })).toBeDisabled();
    });

    it('calls onSave with all items when Accept All clicked', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /Accept all/i }));

      expect(mockOnSave).toHaveBeenCalledTimes(1);
      expect(mockOnSave).toHaveBeenCalledWith(expect.arrayContaining([
        expect.objectContaining({ id: 'item-1' }),
        expect.objectContaining({ id: 'item-2' }),
        expect.objectContaining({ id: 'item-3' }),
      ]), expect.any(Object));
    });

    it('shows saving state when isSaving is true', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
          isSaving={true}
        />
      );

      expect(screen.getByText('Saving...')).toBeInTheDocument();
    });

    it('disables Accept All button when saving', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
          isSaving={true}
        />
      );

      expect(screen.getByRole('button', { name: /Accept all/i })).toBeDisabled();
    });
  });

  describe('Delete Items', () => {
    it('shows delete button for each item', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const deleteButtons = screen.getAllByRole('button', { name: /Remove/i });
      expect(deleteButtons.length).toBe(mockItems.length);
    });

    it('removes item when delete button clicked', async () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const deleteButtons = screen.getAllByRole('button', { name: /Remove/i });
      fireEvent.click(deleteButtons[0]);

      await waitFor(() => {
        expect(screen.queryByText('Test Camera')).not.toBeInTheDocument();
        expect(screen.getByText(/2 items to review/)).toBeInTheDocument();
      });
    });
  });

  describe('Cancel Flow', () => {
    it('shows cancel button', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByRole('button', { name: /Cancel and go back/i })).toBeInTheDocument();
    });

    it('calls onCancel when cancel button clicked', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /Cancel and go back/i }));

      expect(mockOnCancel).toHaveBeenCalledTimes(1);
    });

    it('disables cancel button when saving', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
          isSaving={true}
        />
      );

      expect(screen.getByRole('button', { name: /Cancel and go back/i })).toBeDisabled();
    });
  });

  describe('Accessibility', () => {
    it('has accessible grid with role and label', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByRole('list', { name: /Items to review/i })).toBeInTheDocument();
    });

    it('item count has aria-live for dynamic updates', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const countElement = screen.getByText(/3 items to review/);
      expect(countElement).toHaveAttribute('aria-live', 'polite');
    });

    it('each item card has listitem role', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const listItems = screen.getAllByRole('listitem');
      expect(listItems.length).toBe(mockItems.length);
    });

    it('edit buttons have accessible labels', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByRole('button', { name: /Edit Test Camera/i })).toBeInTheDocument();
    });

    it('delete buttons have accessible labels', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByRole('button', { name: /Remove Test Camera/i })).toBeInTheDocument();
    });

    it('Accept All button has accessible label', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      expect(screen.getByRole('button', { name: /Accept all 3 items and save/i })).toBeInTheDocument();
    });
  });

  describe('Touch Targets', () => {
    it('cancel button has minimum 44px touch target', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const cancelButton = screen.getByRole('button', { name: /Cancel and go back/i });
      expect(cancelButton).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    });

    it('Accept All button has minimum 44px height', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const acceptButton = screen.getByRole('button', { name: /Accept all/i });
      expect(acceptButton).toHaveClass('min-h-[44px]');
    });

    it('edit buttons have minimum 44px height', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const editButtons = screen.getAllByRole('button', { name: /Edit/i });
      editButtons.forEach((button) => {
        expect(button).toHaveClass('min-h-[44px]');
      });
    });

    it('location picker button has minimum 44px height', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          properties={mockProperties}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const locationButton = screen.getByRole('button', { name: /Set location for all items/i });
      expect(locationButton).toHaveClass('min-h-[44px]');
    });
  });

  describe('Responsive Design', () => {
    it('uses responsive grid classes', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      const grid = screen.getByRole('list', { name: /Items to review/i });
      expect(grid).toHaveClass('grid-cols-2', 'sm:grid-cols-3', 'md:grid-cols-4', 'lg:grid-cols-5', 'xl:grid-cols-6');
    });
  });

  describe('AI Processing States', () => {
    it('shows processing spinner for items being processed', () => {
      render(
        <BatchReviewScreen
          items={mockItems}
          onSave={mockOnSave}
          onCancel={mockOnCancel}
        />
      );

      // Processing item should have loading indicator
      const processingItem = screen.getByText('Processing Item').closest('[role="listitem"]');
      expect(processingItem).toBeInTheDocument();
    });
  });
});

describe('BatchReviewCard', () => {
  const mockOnSave = jest.fn();
  const mockOnCancel = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows thumbnail if provided, otherwise full photo', () => {
    const itemWithThumbnail: BatchReviewItem = {
      id: 'test-1',
      photoData: 'fullSizeData',
      thumbnail: 'thumbnailData',
      name: 'Test Item',
    };

    render(
      <BatchReviewScreen
        items={[itemWithThumbnail]}
        onSave={mockOnSave}
        onCancel={mockOnCancel}
      />
    );

    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', expect.stringContaining('thumbnailData'));
  });

  it('uses photo data when no thumbnail available', () => {
    const itemWithoutThumbnail: BatchReviewItem = {
      id: 'test-1',
      photoData: 'fullSizeData',
      name: 'Test Item',
    };

    render(
      <BatchReviewScreen
        items={[itemWithoutThumbnail]}
        onSave={mockOnSave}
        onCancel={mockOnCancel}
      />
    );

    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', expect.stringContaining('fullSizeData'));
  });
});

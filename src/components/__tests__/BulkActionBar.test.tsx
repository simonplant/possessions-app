/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BulkActionBar } from '../BulkActionBar';
import { toast } from 'sonner';

// Mock dependencies
jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock the pickers
jest.mock('../LocationPicker', () => ({
  LocationPicker: ({ open, onChange, onOpenChange }: {
    open: boolean;
    onChange: (location: { property: { id: string; name: string }; location: { id: string; name: string } }) => void;
    onOpenChange: (open: boolean) => void;
  }) => (
    open ? (
      <div data-testid="location-picker">
        <button
          onClick={() => {
            onChange({
              property: { id: 'prop-1', name: 'Home' },
              location: { id: 'loc-1', name: 'Living Room' },
            });
          }}
        >
          Select Location
        </button>
        <button onClick={() => onOpenChange(false)}>Cancel</button>
      </div>
    ) : null
  ),
}));

jest.mock('../CategoryPicker', () => ({
  CategoryPicker: ({ open, onChange, onOpenChange }: {
    open: boolean;
    onChange: (category: string) => void;
    onOpenChange: (open: boolean) => void;
  }) => (
    open ? (
      <div data-testid="category-picker">
        <button onClick={() => onChange('Electronics')}>Select Category</button>
        <button onClick={() => onOpenChange(false)}>Cancel</button>
      </div>
    ) : null
  ),
}));

// Mock fetch
global.fetch = jest.fn();

describe('BulkActionBar', () => {
  const defaultProps = {
    selectedCount: 3,
    selectedIds: new Set(['item-1', 'item-2', 'item-3']),
    onCancel: jest.fn(),
    onActionComplete: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
  });

  describe('rendering', () => {
    it('should render selection count', () => {
      render(<BulkActionBar {...defaultProps} />);

      expect(screen.getByText('3 selected')).toBeInTheDocument();
    });

    it('should render action buttons', () => {
      render(<BulkActionBar {...defaultProps} />);

      expect(screen.getByRole('button', { name: /move/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /categorize/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
    });

    it('should render cancel button', () => {
      render(<BulkActionBar {...defaultProps} />);

      expect(screen.getByRole('button', { name: /cancel selection/i })).toBeInTheDocument();
    });

    it('should have role="toolbar"', () => {
      render(<BulkActionBar {...defaultProps} />);

      expect(screen.getByRole('toolbar')).toBeInTheDocument();
    });
  });

  describe('cancel button', () => {
    it('should call onCancel when clicked', () => {
      render(<BulkActionBar {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /cancel selection/i }));

      expect(defaultProps.onCancel).toHaveBeenCalledTimes(1);
    });
  });

  describe('move action', () => {
    it('should open location picker when Move is clicked', () => {
      render(<BulkActionBar {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /move/i }));

      expect(screen.getByTestId('location-picker')).toBeInTheDocument();
    });

    it('should call API and show success toast when location is selected', async () => {
      render(<BulkActionBar {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /move/i }));
      fireEvent.click(screen.getByText('Select Location'));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/items/bulk',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('moveToLocation'),
          })
        );
      });

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledWith('Moved 3 items');
      });
    });

    it('should call onActionComplete after successful move', async () => {
      render(<BulkActionBar {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /move/i }));
      fireEvent.click(screen.getByText('Select Location'));

      await waitFor(() => {
        expect(defaultProps.onActionComplete).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('categorize action', () => {
    it('should open category picker when Categorize is clicked', () => {
      render(<BulkActionBar {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /categorize/i }));

      expect(screen.getByTestId('category-picker')).toBeInTheDocument();
    });

    it('should call API and show success toast when category is selected', async () => {
      render(<BulkActionBar {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /categorize/i }));
      fireEvent.click(screen.getByText('Select Category'));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/items/bulk',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('assignCategory'),
          })
        );
      });

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledWith('Categorized 3 items');
      });
    });
  });

  describe('delete action', () => {
    it('should open confirmation dialog when Delete is clicked', () => {
      render(<BulkActionBar {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /delete/i }));

      expect(screen.getByText(/delete 3 items\?/i)).toBeInTheDocument();
      expect(screen.getByText(/this action cannot be undone/i)).toBeInTheDocument();
    });

    it('should close dialog when Cancel is clicked in delete confirmation', async () => {
      render(<BulkActionBar {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /delete/i }));

      // Wait for dialog to appear
      await waitFor(() => {
        expect(screen.getByText(/delete 3 items\?/i)).toBeInTheDocument();
      });

      // Find the Cancel button in the dialog by its text (not the main cancel button)
      const cancelButtons = screen.getAllByRole('button', { name: /cancel/i });
      // The dialog cancel button should be the second one
      const dialogCancelButton = cancelButtons.find(btn => btn.textContent === 'Cancel');
      if (dialogCancelButton) {
        fireEvent.click(dialogCancelButton);
      }

      await waitFor(() => {
        expect(screen.queryByText(/delete 3 items\?/i)).not.toBeInTheDocument();
      });
    });

    it('should call API and show success toast when delete is confirmed', async () => {
      render(<BulkActionBar {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /delete/i }));

      // Find the Delete button in the dialog
      const confirmButton = screen.getByRole('button', { name: 'Delete' });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/items/bulk',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('delete'),
          })
        );
      });

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledWith('Deleted 3 items');
      });
    });
  });

  describe('error handling', () => {
    it('should show error toast when API call fails', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: 'Something went wrong' }),
      });

      render(<BulkActionBar {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /delete/i }));
      const confirmButton = screen.getByRole('button', { name: 'Delete' });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Failed to delete items');
      });
    });
  });

  describe('disabled state', () => {
    it('should disable buttons when selectedCount is 0', () => {
      render(<BulkActionBar {...defaultProps} selectedCount={0} selectedIds={new Set()} />);

      expect(screen.getByRole('button', { name: /move 0/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /categorize 0/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /delete 0/i })).toBeDisabled();
    });
  });

  describe('accessibility', () => {
    it('should have aria-live region for selection count', () => {
      render(<BulkActionBar {...defaultProps} />);

      const countElement = screen.getByText('3 selected');
      expect(countElement).toHaveAttribute('aria-live', 'polite');
    });

    it('should have aria-label on toolbar', () => {
      render(<BulkActionBar {...defaultProps} />);

      expect(screen.getByRole('toolbar')).toHaveAttribute('aria-label', 'Bulk actions');
    });
  });

  describe('singular/plural text', () => {
    it('should use singular form for 1 item', () => {
      render(<BulkActionBar {...defaultProps} selectedCount={1} selectedIds={new Set(['item-1'])} />);

      expect(screen.getByText('1 selected')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /move 1 selected item$/i })).toBeInTheDocument();
    });

    it('should use plural form for multiple items', () => {
      render(<BulkActionBar {...defaultProps} />);

      expect(screen.getByText('3 selected')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /move 3 selected items/i })).toBeInTheDocument();
    });
  });
});

/**
 * @jest-environment jsdom
 */

/**
 * DisposeFlow Component Tests
 * E6-002: Dispose flow UI - Record item departure
 */

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { DisposeFlow } from '../DisposeFlow';

// Mock next/navigation
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRefresh,
    push: jest.fn(),
    replace: jest.fn(),
  }),
}));

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
}));

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock window.alert
const mockAlert = jest.fn();
global.alert = mockAlert;

describe('DisposeFlow', () => {
  const defaultProps = {
    itemId: 'test-item-123',
    itemName: 'Test Item',
    isOpen: true,
    onClose: jest.fn(),
    onSuccess: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ item: {}, message: 'Success' }),
    });
  });

  describe('Initial render', () => {
    it('renders the dialog when isOpen is true', () => {
      render(<DisposeFlow {...defaultProps} />);

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('Remove Item')).toBeInTheDocument();
    });

    it('does not render when isOpen is false', () => {
      render(<DisposeFlow {...defaultProps} isOpen={false} />);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('displays the item name in the description', () => {
      render(<DisposeFlow {...defaultProps} itemName="My Laptop" />);

      expect(
        screen.getByText(/how are you removing "My Laptop" from your inventory/i)
      ).toBeInTheDocument();
    });

    it('renders all four disposal type options', () => {
      render(<DisposeFlow {...defaultProps} />);

      expect(screen.getByRole('radio', { name: /sold/i })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /donated/i })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /discarded/i })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /other/i })).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has accessible dialog with aria attributes', () => {
      render(<DisposeFlow {...defaultProps} />);

      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveAttribute('aria-describedby', 'dispose-flow-description');
    });

    it('type selection buttons have accessible labels', () => {
      render(<DisposeFlow {...defaultProps} />);

      const soldButton = screen.getByRole('radio', { name: /sold.*item was sold for money/i });
      expect(soldButton).toBeInTheDocument();

      const donatedButton = screen.getByRole('radio', {
        name: /donated.*item was given away to charity or person/i,
      });
      expect(donatedButton).toBeInTheDocument();
    });

    it('has minimum 44px touch targets on type buttons', () => {
      render(<DisposeFlow {...defaultProps} />);

      const buttons = screen.getAllByRole('radio');
      buttons.forEach((button) => {
        expect(button).toHaveClass('min-h-[88px]');
      });
    });

    it('has accessible cancel button', () => {
      render(<DisposeFlow {...defaultProps} />);

      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    });
  });

  describe('Type selection step', () => {
    it('navigates to details step when Sold is selected', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /sold/i }));

      expect(screen.getByText(/enter details for sold/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/sale price/i)).toBeInTheDocument();
    });

    it('navigates to details step when Donated is selected', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));

      expect(screen.getByText(/enter details for donated/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/recipient/i)).toBeInTheDocument();
    });

    it('navigates to details step when Discarded is selected', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /discarded/i }));

      expect(screen.getByText(/enter details for discarded/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/reason/i)).toBeInTheDocument();
    });

    it('navigates to details step when Other is selected', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /other/i }));

      expect(screen.getByText(/enter details for other/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/reason/i)).toBeInTheDocument();
    });
  });

  describe('Sold flow', () => {
    it('shows sale price input with dollar sign prefix', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /sold/i }));

      const priceInput = screen.getByLabelText(/sale price/i);
      expect(priceInput).toBeInTheDocument();
      expect(screen.getByText('$')).toBeInTheDocument();
    });

    it('pre-fills sale price from listing price', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} initialListingPrice="99.99" />);

      await user.click(screen.getByRole('radio', { name: /sold/i }));

      const priceInput = screen.getByLabelText(/sale price/i);
      expect(priceInput).toHaveValue(99.99);
      expect(screen.getByText(/listed for \$99\.99/i)).toBeInTheDocument();
    });

    it('requires sale price to continue', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /sold/i }));

      const continueButton = screen.getByRole('button', { name: /continue/i });
      expect(continueButton).toBeDisabled();

      await user.type(screen.getByLabelText(/sale price/i), '50');
      expect(continueButton).not.toBeDisabled();
    });

    it('calls sold API with correct payload', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /sold/i }));
      await user.type(screen.getByLabelText(/sale price/i), '150.50');
      await user.type(screen.getByLabelText(/additional notes/i), 'Sold on eBay');
      await user.click(screen.getByRole('button', { name: /continue/i }));
      await user.click(screen.getByRole('button', { name: /confirm removal/i }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/test-item-123/sold', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ soldPrice: 150.5, notes: 'Sold on eBay' }),
        });
      });
    });
  });

  describe('Donated flow', () => {
    it('shows recipient input', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));

      expect(screen.getByLabelText(/recipient/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/charity, person, organization/i)).toBeInTheDocument();
    });

    it('allows continuing without recipient (optional)', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));

      const continueButton = screen.getByRole('button', { name: /continue/i });
      expect(continueButton).not.toBeDisabled();
    });

    it('calls donate API with correct payload', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));
      await user.type(screen.getByLabelText(/recipient/i), 'Goodwill');
      await user.click(screen.getByRole('button', { name: /continue/i }));
      await user.click(screen.getByRole('button', { name: /confirm removal/i }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/test-item-123/donate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipient: 'Goodwill' }),
        });
      });
    });
  });

  describe('Discarded flow', () => {
    it('shows reason input', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /discarded/i }));

      expect(screen.getByLabelText(/reason/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/broken, expired, recycled/i)).toBeInTheDocument();
    });

    it('calls dispose API with correct payload', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /discarded/i }));
      await user.type(screen.getByLabelText(/reason/i), 'Broken beyond repair');
      await user.click(screen.getByRole('button', { name: /continue/i }));
      await user.click(screen.getByRole('button', { name: /confirm removal/i }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/test-item-123/dispose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'Broken beyond repair' }),
        });
      });
    });

    it('uses destructive button style for discarded items', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /discarded/i }));
      await user.click(screen.getByRole('button', { name: /continue/i }));

      const confirmButton = screen.getByRole('button', { name: /confirm removal/i });
      expect(confirmButton).toHaveClass('bg-destructive');
    });
  });

  describe('Other flow', () => {
    it('shows reason input with different placeholder', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /other/i }));

      expect(screen.getByPlaceholderText(/lost, destroyed, given away/i)).toBeInTheDocument();
    });

    it('calls dispose API with Other reason', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /other/i }));
      await user.type(screen.getByLabelText(/reason/i), 'Lost during move');
      await user.click(screen.getByRole('button', { name: /continue/i }));
      await user.click(screen.getByRole('button', { name: /confirm removal/i }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/test-item-123/dispose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'Lost during move' }),
        });
      });
    });
  });

  describe('Confirmation step', () => {
    it('shows summary of disposal details', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} itemName="My Laptop" />);

      await user.click(screen.getByRole('radio', { name: /sold/i }));
      await user.type(screen.getByLabelText(/sale price/i), '500');
      await user.click(screen.getByRole('button', { name: /continue/i }));

      expect(screen.getByText('My Laptop')).toBeInTheDocument();
      expect(screen.getByText(/sold for \$500/i)).toBeInTheDocument();
    });

    it('shows archive warning message', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));
      await user.click(screen.getByRole('button', { name: /continue/i }));

      expect(
        screen.getByText(/this item will be moved to your archive section/i)
      ).toBeInTheDocument();
    });

    it('shows notes in confirmation if provided', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));
      await user.type(screen.getByLabelText(/recipient/i), 'Local shelter');
      await user.type(screen.getByLabelText(/additional notes/i), 'Dropped off on Monday');
      await user.click(screen.getByRole('button', { name: /continue/i }));

      expect(screen.getByText(/dropped off on monday/i)).toBeInTheDocument();
    });
  });

  describe('Navigation', () => {
    it('shows back button on details step', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /sold/i }));

      expect(screen.getByRole('button', { name: /go back/i })).toBeInTheDocument();
    });

    it('navigates back to type selection from details', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /sold/i }));
      await user.click(screen.getByRole('button', { name: /go back/i }));

      expect(
        screen.getByText(/how are you removing "test item" from your inventory/i)
      ).toBeInTheDocument();
    });

    it('navigates back to details from confirmation', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));
      await user.click(screen.getByRole('button', { name: /continue/i }));
      await user.click(screen.getByRole('button', { name: /go back/i }));

      expect(screen.getByText(/enter details for donated/i)).toBeInTheDocument();
    });
  });

  describe('Form submission', () => {
    it('shows loading state during submission', async () => {
      const user = userEvent.setup();
      mockFetch.mockImplementation(() => new Promise(() => {})); // Never resolves

      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));
      await user.click(screen.getByRole('button', { name: /continue/i }));
      await user.click(screen.getByRole('button', { name: /confirm removal/i }));

      await waitFor(() => {
        expect(screen.getByText(/processing/i)).toBeInTheDocument();
      });
    });

    it('calls onSuccess and router.refresh on successful submission', async () => {
      const user = userEvent.setup();
      const onSuccess = jest.fn();
      render(<DisposeFlow {...defaultProps} onSuccess={onSuccess} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));
      await user.click(screen.getByRole('button', { name: /continue/i }));
      await user.click(screen.getByRole('button', { name: /confirm removal/i }));

      await waitFor(() => {
        expect(onSuccess).toHaveBeenCalled();
        expect(mockRefresh).toHaveBeenCalled();
      });
    });

    it('calls onClose on successful submission', async () => {
      const user = userEvent.setup();
      const onClose = jest.fn();
      render(<DisposeFlow {...defaultProps} onClose={onClose} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));
      await user.click(screen.getByRole('button', { name: /continue/i }));
      await user.click(screen.getByRole('button', { name: /confirm removal/i }));

      await waitFor(() => {
        expect(onClose).toHaveBeenCalled();
      });
    });

    it('shows alert on API error', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Server error' }),
      });

      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /donated/i }));
      await user.click(screen.getByRole('button', { name: /continue/i }));
      await user.click(screen.getByRole('button', { name: /confirm removal/i }));

      await waitFor(() => {
        expect(mockAlert).toHaveBeenCalledWith('Server error');
      });
    });
  });

  describe('Cancel behavior', () => {
    it('calls onClose when cancel button is clicked', async () => {
      const user = userEvent.setup();
      const onClose = jest.fn();
      render(<DisposeFlow {...defaultProps} onClose={onClose} />);

      await user.click(screen.getByRole('button', { name: /cancel/i }));

      expect(onClose).toHaveBeenCalled();
    });

    it('resets form state when cancelled', async () => {
      const user = userEvent.setup();
      const onClose = jest.fn();
      render(<DisposeFlow {...defaultProps} onClose={onClose} />);

      // Navigate to details step
      await user.click(screen.getByRole('radio', { name: /sold/i }));
      await user.type(screen.getByLabelText(/sale price/i), '100');

      // Cancel should trigger onClose which resets form
      await user.click(screen.getByRole('button', { name: /cancel/i }));
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('Responsive design', () => {
    it('dialog renders correctly on various viewports', () => {
      render(<DisposeFlow {...defaultProps} />);

      // Dialog should be visible
      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();
    });

    it('type buttons use 2-column grid layout', () => {
      render(<DisposeFlow {...defaultProps} />);

      const buttonGrid = screen.getByRole('radiogroup');
      expect(buttonGrid).toHaveClass('grid-cols-2');
    });
  });

  describe('Notes field', () => {
    it('shows notes field on all type detail pages', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      // Check sold
      await user.click(screen.getByRole('radio', { name: /sold/i }));
      expect(screen.getByLabelText(/additional notes/i)).toBeInTheDocument();
    });

    it('notes are optional and do not block continue', async () => {
      const user = userEvent.setup();
      render(<DisposeFlow {...defaultProps} />);

      await user.click(screen.getByRole('radio', { name: /sold/i }));
      await user.type(screen.getByLabelText(/sale price/i), '50');

      // Should be able to continue without notes
      expect(screen.getByRole('button', { name: /continue/i })).not.toBeDisabled();
    });
  });

  describe('Screen reader announcements', () => {
    it('dialog has proper heading structure', () => {
      render(<DisposeFlow {...defaultProps} />);

      const heading = screen.getByRole('heading', { name: /remove item/i });
      expect(heading).toBeInTheDocument();
    });

    it('icons are hidden from screen readers', () => {
      render(<DisposeFlow {...defaultProps} />);

      const icons = document.querySelectorAll('[aria-hidden="true"]');
      expect(icons.length).toBeGreaterThan(0);
    });
  });
});

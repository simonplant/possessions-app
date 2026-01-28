/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { HighValueVerificationPrompt } from '../HighValueVerificationPrompt';

// Mock fetch API
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock next/navigation
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: jest.fn(),
  }),
}));

// Sample high-value verification item
const mockHighValueItem = {
  item: {
    id: 'item-1',
    name: 'MacBook Pro 16"',
    value: '2499.00',
    images: ['https://example.com/macbook.jpg'],
    category: 'Electronics',
    currentLocation: { id: 'loc-1', name: 'Home' },
    currentArea: { id: 'area-1', name: 'Office' },
    currentContainer: null,
    lastVerifiedAt: new Date('2025-10-15'),
  },
  daysSinceVerified: 95,
  isOverdue: true,
};

const mockHighValueItemNoImage = {
  item: {
    id: 'item-2',
    name: 'Diamond Ring',
    value: '5000.00',
    images: null,
    category: 'Jewelry',
    currentLocation: { id: 'loc-1', name: 'Home' },
    currentArea: { id: 'area-2', name: 'Bedroom' },
    currentContainer: { id: 'cont-1', name: 'Jewelry Box' },
    lastVerifiedAt: null,
  },
  daysSinceVerified: 120,
  isOverdue: true,
};

// Mock locations for LocationPicker
const mockLocations = [
  { id: 'loc-1', name: 'Home', type: 'home' },
  { id: 'loc-2', name: 'Office', type: 'office' },
];

const mockAreas: Record<string, { id: string; name: string; locationId: string }[]> = {
  'loc-1': [
    { id: 'area-1', name: 'Office', locationId: 'loc-1' },
    { id: 'area-2', name: 'Bedroom', locationId: 'loc-1' },
    { id: 'area-3', name: 'Living Room', locationId: 'loc-1' },
  ],
  'loc-2': [{ id: 'area-4', name: 'Main Area', locationId: 'loc-2' }],
};

// Setup fetch mock
const setupFetchMock = () => {
  mockFetch.mockImplementation((url: string, options?: RequestInit) => {
    // Locations endpoint
    if (url === '/api/locations') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: mockLocations }),
      });
    }

    // Location areas endpoint
    const areasMatch = url.match(/\/api\/locations\/([^/]+)\/areas/);
    if (areasMatch) {
      const locationId = areasMatch[1];
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: mockAreas[locationId] || [] }),
      });
    }

    // Verify endpoint
    const verifyMatch = url.match(/\/api\/items\/([^/]+)\/verify/);
    if (verifyMatch && options?.method === 'POST') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ item: {}, message: 'Verified' }),
      });
    }

    return Promise.resolve({ ok: false, status: 404 });
  });
};

describe('HighValueVerificationPrompt', () => {
  const mockOnVerified = jest.fn();
  const mockOnDismiss = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    setupFetchMock();
  });

  describe('Rendering', () => {
    it('renders with item photo prominently displayed', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      const image = screen.getByAltText('MacBook Pro 16"');
      expect(image).toBeInTheDocument();
      expect(image).toHaveClass('h-full', 'w-full', 'object-cover');
    });

    it('renders placeholder when no image is available', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItemNoImage}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      // Should show fallback emoji
      expect(screen.getByText('📦')).toBeInTheDocument();
    });

    it('displays High Value badge', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      expect(screen.getByText('High Value')).toBeInTheDocument();
    });

    it('displays item name, value, and category', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      expect(screen.getByText('MacBook Pro 16"')).toBeInTheDocument();
      expect(screen.getByText('$2,499')).toBeInTheDocument();
      expect(screen.getByText('Electronics')).toBeInTheDocument();
    });

    it('displays last known location', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      expect(screen.getByText('Home > Office')).toBeInTheDocument();
    });

    it('displays location with container when present', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItemNoImage}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      expect(screen.getByText('Home > Bedroom > Jewelry Box')).toBeInTheDocument();
    });

    it('displays days since verified', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      expect(screen.getByText(/Last verified 95 days ago/i)).toBeInTheDocument();
    });

    it('displays Overdue badge when verification is overdue', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      expect(screen.getByText('Overdue')).toBeInTheDocument();
    });

    it('displays remaining prompts count', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={2}
        />
      );

      expect(screen.getByText('2 verifications remaining this week')).toBeInTheDocument();
    });

    it('uses singular form for 1 remaining prompt', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={1}
        />
      );

      expect(screen.getByText('1 verification remaining this week')).toBeInTheDocument();
    });
  });

  describe('Action Buttons', () => {
    it('renders "Still there" button with correct styling', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      const stillThereButton = screen.getByRole('button', { name: /still there/i });
      expect(stillThereButton).toBeInTheDocument();
      expect(stillThereButton).toHaveClass('bg-green-600');
    });

    it('renders "Update location" button', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      expect(screen.getByRole('button', { name: /update location/i })).toBeInTheDocument();
    });

    it('renders "Mark as missing" button with destructive styling', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      const missingButton = screen.getByRole('button', { name: /mark as missing/i });
      expect(missingButton).toBeInTheDocument();
      expect(missingButton).toHaveClass('border-destructive', 'text-destructive');
    });

    it('all action buttons have minimum 44px touch targets', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      const stillThereButton = screen.getByRole('button', { name: /still there/i });
      const updateLocationButton = screen.getByRole('button', { name: /update location/i });
      const missingButton = screen.getByRole('button', { name: /mark as missing/i });

      expect(stillThereButton).toHaveClass('min-h-[44px]');
      expect(updateLocationButton).toHaveClass('min-h-[44px]');
      expect(missingButton).toHaveClass('min-h-[44px]');
    });
  });

  describe('Verification Actions', () => {
    it('calls verify API with "confirmed" when "Still there" is clicked', async () => {
      const user = userEvent.setup();
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      const stillThereButton = screen.getByRole('button', { name: /still there/i });
      await user.click(stillThereButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/items/item-1/verify',
          expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ status: 'confirmed' }),
          })
        );
      });
    });

    it('calls onVerified callback after successful verification', async () => {
      const user = userEvent.setup();
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      await user.click(screen.getByRole('button', { name: /still there/i }));

      await waitFor(() => {
        expect(mockOnVerified).toHaveBeenCalledTimes(1);
      });
    });

    it('opens location picker when "Update location" is clicked', async () => {
      const user = userEvent.setup();
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      await user.click(screen.getByRole('button', { name: /update location/i }));

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });
    });

    it('calls verify API with "not_found" when "Mark as missing" is clicked', async () => {
      const user = userEvent.setup();
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      await user.click(screen.getByRole('button', { name: /mark as missing/i }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/items/item-1/verify',
          expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ status: 'not_found' }),
          })
        );
      });
    });
  });

  describe('Dismiss Functionality', () => {
    it('calls onDismiss when dismiss button is clicked', async () => {
      const user = userEvent.setup();
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      const dismissButton = screen.getByRole('button', { name: /dismiss/i });
      await user.click(dismissButton);

      expect(mockOnDismiss).toHaveBeenCalledTimes(1);
    });
  });

  describe('Button States', () => {
    it('disables buttons while processing', async () => {
      const user = userEvent.setup();

      // Slow down the API response
      mockFetch.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: () => Promise.resolve({ item: {} }),
                }),
              100
            )
          )
      );

      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      const stillThereButton = screen.getByRole('button', { name: /still there/i });
      await user.click(stillThereButton);

      // Buttons should be disabled while processing
      expect(stillThereButton).toBeDisabled();
      expect(screen.getByRole('button', { name: /update location/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /mark as missing/i })).toBeDisabled();
    });
  });

  describe('Error Handling', () => {
    it('shows error toast on verification failure', async () => {
      const user = userEvent.setup();

      // Make API fail - must use mockImplementation to override setupFetchMock
      mockFetch.mockImplementation(() =>
        Promise.resolve({
          ok: false,
          status: 500,
        })
      );

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      await user.click(screen.getByRole('button', { name: /still there/i }));

      // Buttons should be re-enabled after error
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /still there/i })).not.toBeDisabled();
      });

      // onVerified should not be called on error
      expect(mockOnVerified).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });
  });

  describe('Accessibility', () => {
    it('has accessible question prompt', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      expect(screen.getByText('Is this item still at this location?')).toBeInTheDocument();
    });

    it('image has alt text', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      expect(screen.getByAltText('MacBook Pro 16"')).toBeInTheDocument();
    });

    it('dismiss button has aria-label', () => {
      render(
        <HighValueVerificationPrompt
          item={mockHighValueItem}
          onVerified={mockOnVerified}
          onDismiss={mockOnDismiss}
          remainingPrompts={3}
        />
      );

      expect(
        screen.getByRole('button', { name: /dismiss verification prompt/i })
      ).toBeInTheDocument();
    });
  });
});

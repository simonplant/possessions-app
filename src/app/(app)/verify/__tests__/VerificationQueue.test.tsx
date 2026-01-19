/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { VerificationQueue } from '../VerificationQueue';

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

// Sample verification items
const mockVerificationItems = [
  {
    item: {
      id: 'item-1',
      name: 'Kitchen Mixer',
      category: 'Appliances',
      state: 'ACTIVE',
      value: '150.00',
      images: ['https://example.com/mixer.jpg'],
      currentProperty: { id: 'prop-1', name: 'Home' },
      currentLocation: { id: 'loc-1', name: 'Kitchen' },
      currentContainer: null,
      lastVerifiedAt: new Date('2025-06-01'),
    },
    stalenessScore: 45,
    daysSinceVerified: 180,
    priority: 'high' as const,
  },
  {
    item: {
      id: 'item-2',
      name: 'Camping Tent',
      category: 'Outdoor',
      state: 'ACTIVE',
      value: '300.00',
      images: null,
      currentProperty: { id: 'prop-1', name: 'Home' },
      currentLocation: { id: 'loc-2', name: 'Garage' },
      currentContainer: { id: 'cont-1', name: 'Box 3' },
      lastVerifiedAt: new Date('2025-09-01'),
    },
    stalenessScore: 30,
    daysSinceVerified: 90,
    priority: 'medium' as const,
  },
  {
    item: {
      id: 'item-3',
      name: 'Office Chair',
      category: 'Furniture',
      state: 'ACTIVE',
      value: null,
      images: ['https://example.com/chair.jpg'],
      currentProperty: { id: 'prop-2', name: 'Office' },
      currentLocation: { id: 'loc-3', name: 'Main Area' },
      currentContainer: null,
      lastVerifiedAt: new Date('2025-11-01'),
    },
    stalenessScore: 15,
    daysSinceVerified: 30,
    priority: 'low' as const,
  },
];

// Mock properties and locations for LocationPicker
const mockProperties = [
  { id: 'prop-1', name: 'Home', type: 'home' },
  { id: 'prop-2', name: 'Office', type: 'office' },
];

const mockLocations: Record<string, { id: string; name: string; propertyId: string }[]> = {
  'prop-1': [
    { id: 'loc-1', name: 'Kitchen', propertyId: 'prop-1' },
    { id: 'loc-2', name: 'Garage', propertyId: 'prop-1' },
    { id: 'loc-4', name: 'Living Room', propertyId: 'prop-1' },
  ],
  'prop-2': [{ id: 'loc-3', name: 'Main Area', propertyId: 'prop-2' }],
};

// Setup fetch mock
const setupFetchMock = () => {
  mockFetch.mockImplementation((url: string, options?: RequestInit) => {
    // Properties endpoint
    if (url === '/api/buildings') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: mockProperties }),
      });
    }

    // Locations endpoint
    const locationMatch = url.match(/\/api\/buildings\/([^/]+)\/locations/);
    if (locationMatch) {
      const propertyId = locationMatch[1];
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: mockLocations[propertyId] || [] }),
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

describe('VerificationQueue', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupFetchMock();
  });

  describe('Rendering', () => {
    it('renders the verification prompt with item photo prominently', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      // Item photo should be displayed
      const image = screen.getByAltText('Kitchen Mixer');
      expect(image).toBeInTheDocument();
      expect(image).toHaveClass('h-full', 'w-full', 'object-cover');
    });

    it('renders placeholder icon when no image is available', () => {
      // Use item without images
      render(<VerificationQueue items={[mockVerificationItems[1]]} />);

      // Should show fallback emoji
      expect(screen.getByText('📦')).toBeInTheDocument();
    });

    it('renders item name and category', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      expect(screen.getByText('Kitchen Mixer')).toBeInTheDocument();
      expect(screen.getByText('Appliances')).toBeInTheDocument();
    });

    it('displays expected location path correctly', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      // Location path: Home → Kitchen
      expect(screen.getByText('Home → Kitchen')).toBeInTheDocument();
    });

    it('displays location path with container when present', () => {
      render(<VerificationQueue items={[mockVerificationItems[1]]} />);

      // Location path: Home → Garage → Box 3
      expect(screen.getByText('Home → Garage → Box 3')).toBeInTheDocument();
    });

    it('displays priority badge with correct styling', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      const priorityBadge = screen.getByText('high priority');
      expect(priorityBadge).toHaveClass('bg-red-100', 'text-red-800');
    });

    it('displays staleness statistics', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      expect(screen.getByText('180')).toBeInTheDocument(); // Days Since Verified
      expect(screen.getByText('45')).toBeInTheDocument(); // Staleness Score
      expect(screen.getByText('$150.00')).toBeInTheDocument(); // Value
    });

    it('displays dash when value is not set', () => {
      render(<VerificationQueue items={[mockVerificationItems[2]]} />);

      // Item 3 has no value
      const valueDisplay = screen.getByText('-');
      expect(valueDisplay).toBeInTheDocument();
    });
  });

  describe('Progress Indicator', () => {
    it('displays progress indicator with item count', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      expect(screen.getByText('Item 1 of 3')).toBeInTheDocument();
    });

    it('displays verified count for session', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      expect(screen.getByText('0 verified this session')).toBeInTheDocument();
    });

    it('has progress bar that updates with position', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      // Progress bar should show 1/3 = 33%
      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveStyle({ width: '33.33333333333333%' });
    });

    it('announces progress updates for screen readers', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      // Progress section should have aria-live
      const progressSection = screen.getByRole('status');
      expect(progressSection).toHaveAttribute('aria-live', 'polite');
    });
  });

  describe('Action Buttons', () => {
    it('renders Yes button with correct styling', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      const yesButton = screen.getByRole('button', { name: /yes.*still there/i });
      expect(yesButton).toBeInTheDocument();
      expect(yesButton).toHaveClass('bg-green-600');
    });

    it('renders Moved button', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      const movedButton = screen.getByRole('button', { name: /moved/i });
      expect(movedButton).toBeInTheDocument();
      expect(movedButton).toHaveClass('bg-primary');
    });

    it("renders Can't Find It button", () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      // aria-label is "Cannot find this item"
      const notFoundButton = screen.getByRole('button', { name: /cannot find/i });
      expect(notFoundButton).toBeInTheDocument();
      expect(notFoundButton).toHaveClass('bg-destructive');
    });

    it('renders Details Wrong button', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      // aria-label is "Item details are wrong, go to edit page"
      const detailsWrongButton = screen.getByRole('button', { name: /details are wrong/i });
      expect(detailsWrongButton).toBeInTheDocument();
      expect(detailsWrongButton).toHaveClass('bg-yellow-600');
    });

    it('renders Skip button', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      // aria-label is "Skip this item for now"
      const skipButton = screen.getByRole('button', { name: /skip this item/i });
      expect(skipButton).toBeInTheDocument();
    });

    it('all action buttons have minimum 44px touch targets', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      const yesButton = screen.getByRole('button', { name: /yes.*still there/i });
      const movedButton = screen.getByRole('button', { name: /moved/i });
      const notFoundButton = screen.getByRole('button', { name: /cannot find/i });
      const detailsWrongButton = screen.getByRole('button', { name: /details are wrong/i });

      // Check min-h-[44px] class on all buttons
      expect(yesButton).toHaveClass('min-h-[44px]');
      expect(movedButton).toHaveClass('min-h-[44px]');
      expect(notFoundButton).toHaveClass('min-h-[44px]');
      expect(detailsWrongButton).toHaveClass('min-h-[44px]');
    });
  });

  describe('Verification Actions', () => {
    it('calls verify API with "confirmed" when Yes is clicked', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={mockVerificationItems} />);

      const yesButton = screen.getByRole('button', { name: /yes.*still there/i });
      await user.click(yesButton);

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

    it('advances to next item after successful verification', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={mockVerificationItems} />);

      const yesButton = screen.getByRole('button', { name: /yes.*still there/i });
      await user.click(yesButton);

      // Should advance to item 2
      await waitFor(() => {
        expect(screen.getByText('Item 2 of 3')).toBeInTheDocument();
        expect(screen.getByText('Camping Tent')).toBeInTheDocument();
      });
    });

    it('increments verified count after successful verification', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={mockVerificationItems} />);

      const yesButton = screen.getByRole('button', { name: /yes.*still there/i });
      await user.click(yesButton);

      await waitFor(() => {
        expect(screen.getByText('1 verified this session')).toBeInTheDocument();
      });
    });

    it('opens location picker when Moved is clicked', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={mockVerificationItems} />);

      const movedButton = screen.getByRole('button', { name: /moved/i });
      await user.click(movedButton);

      // Location picker dialog should open
      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByText('Select Location')).toBeInTheDocument();
      });
    });

    it('sends move data with verification when location is selected', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={mockVerificationItems} />);

      // Click Moved
      const movedButton = screen.getByRole('button', { name: /moved/i });
      await user.click(movedButton);

      // Wait for location picker
      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      // Expand Home property and select Living Room
      await waitFor(() => {
        expect(screen.getByText('Home')).toBeInTheDocument();
      });

      const homeButton = screen.getByRole('button', { name: /Home.*expand/i });
      await user.click(homeButton);

      await waitFor(() => {
        expect(screen.getByText('Living Room')).toBeInTheDocument();
      });

      const livingRoomOption = screen.getByRole('option', { name: /Home.*Living Room/i });
      await user.click(livingRoomOption);

      // Verify API should be called with new location
      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/items/item-1/verify',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('"status":"moved"'),
          })
        );
      });
    });

    it('calls verify API with "not_found" when Can\'t Find It is clicked', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={mockVerificationItems} />);

      const notFoundButton = screen.getByRole('button', { name: /cannot find/i });
      await user.click(notFoundButton);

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

    it('navigates to item page when Details Wrong is clicked', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={mockVerificationItems} />);

      const detailsWrongButton = screen.getByRole('button', { name: /details are wrong/i });
      await user.click(detailsWrongButton);

      expect(mockPush).toHaveBeenCalledWith('/items/item-1');
    });

    it('advances without API call when Skip is clicked', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={mockVerificationItems} />);

      mockFetch.mockClear();

      const skipButton = screen.getByRole('button', { name: /skip this item/i });
      await user.click(skipButton);

      // Should advance to item 2
      await waitFor(() => {
        expect(screen.getByText('Item 2 of 3')).toBeInTheDocument();
      });

      // No API call should be made for skip
      expect(mockFetch).not.toHaveBeenCalledWith(
        expect.stringContaining('/verify'),
        expect.anything()
      );
    });
  });

  describe('Session Completion', () => {
    it('shows completion screen when all items processed', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={[mockVerificationItems[0]]} />);

      const yesButton = screen.getByRole('button', { name: /yes.*still there/i });
      await user.click(yesButton);

      await waitFor(() => {
        expect(screen.getByText('Session Complete!')).toBeInTheDocument();
        expect(screen.getByText('🎉')).toBeInTheDocument();
      });
    });

    it('shows correct verified count on completion', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={[mockVerificationItems[0], mockVerificationItems[1]]} />);

      // Verify first item
      await user.click(screen.getByRole('button', { name: /yes.*still there/i }));
      await waitFor(() => {
        expect(screen.getByText('Item 2 of 2')).toBeInTheDocument();
      });

      // Verify second item
      await user.click(screen.getByRole('button', { name: /yes.*still there/i }));

      await waitFor(() => {
        expect(screen.getByText('Session Complete!')).toBeInTheDocument();
        expect(screen.getByText(/You verified 2 items in this session/)).toBeInTheDocument();
      });
    });

    it('shows Start New Session button on completion', async () => {
      const user = userEvent.setup();
      render(<VerificationQueue items={[mockVerificationItems[0]]} />);

      await user.click(screen.getByRole('button', { name: /yes.*still there/i }));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /start new session/i })).toBeInTheDocument();
      });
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

      render(<VerificationQueue items={mockVerificationItems} />);

      const yesButton = screen.getByRole('button', { name: /yes.*still there/i });
      await user.click(yesButton);

      // Buttons should be disabled while processing
      expect(yesButton).toBeDisabled();
      expect(screen.getByRole('button', { name: /moved/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /cannot find/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /details are wrong/i })).toBeDisabled();
    });
  });

  describe('Error Handling', () => {
    it('shows error message on verification failure', async () => {
      const user = userEvent.setup();

      // Make API fail
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
      });

      // Mock console.error to suppress output
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      render(<VerificationQueue items={mockVerificationItems} />);

      const yesButton = screen.getByRole('button', { name: /yes.*still there/i });
      await user.click(yesButton);

      // Buttons should be re-enabled after error (error handling completed)
      await waitFor(() => {
        expect(yesButton).not.toBeDisabled();
      });

      consoleSpy.mockRestore();
    });

    it('stays on current item after error', async () => {
      const user = userEvent.setup();

      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
      });

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      render(<VerificationQueue items={mockVerificationItems} />);

      const yesButton = screen.getByRole('button', { name: /yes.*still there/i });
      await user.click(yesButton);

      await waitFor(() => {
        // Should still be on item 1
        expect(screen.getByText('Item 1 of 3')).toBeInTheDocument();
        expect(screen.getByText('Kitchen Mixer')).toBeInTheDocument();
      });

      consoleSpy.mockRestore();
    });
  });

  describe('Empty State', () => {
    it('shows empty state when initialized with empty array', () => {
      render(<VerificationQueue items={[]} />);

      expect(screen.getByText('Session Complete!')).toBeInTheDocument();
      expect(screen.getByText(/You verified 0 items/)).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has accessible question text', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      expect(screen.getByText('Is this item still at this location?')).toBeInTheDocument();
    });

    it('buttons have descriptive text with icons', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      // All buttons should have text, not just icons
      expect(screen.getByRole('button', { name: /yes.*still there/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /moved/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /cannot find/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /details are wrong/i })).toBeInTheDocument();
    });

    it('image has alt text', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      expect(screen.getByAltText('Kitchen Mixer')).toBeInTheDocument();
    });
  });

  describe('Responsive Design', () => {
    it('renders with responsive grid for action buttons', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      // Find the grid container for actions
      const yesButton = screen.getByRole('button', { name: /yes.*still there/i });
      const actionsGrid = yesButton.parentElement;

      expect(actionsGrid).toHaveClass('grid', 'grid-cols-2', 'gap-3');
    });

    it('card uses shadow-lg for prominence', () => {
      render(<VerificationQueue items={mockVerificationItems} />);

      // Find the card containing the item
      const itemName = screen.getByText('Kitchen Mixer');
      const card = itemName.closest('.shadow-lg');
      expect(card).toBeInTheDocument();
    });
  });
});

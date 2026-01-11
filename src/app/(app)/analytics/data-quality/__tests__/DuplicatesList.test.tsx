/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { DuplicatesList } from '../DuplicatesList';
import type { DuplicatePair } from '@/services/duplicate-detection';

// Mock fetch API
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock localStorage
const mockLocalStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn((key: string) => store[key] || null),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
    }),
    clear: jest.fn(() => {
      store = {};
    }),
  };
})();
Object.defineProperty(window, 'localStorage', { value: mockLocalStorage });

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

// Sample duplicate pairs
const mockDuplicatePairs: DuplicatePair[] = [
  {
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
      category: 'Accessories',
      images: [],
      value: '55',
      state: 'ACTIVE',
      currentBuildingId: 'building-1',
      currentLocationId: null,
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
  },
  {
    item1: {
      id: 'item-3',
      name: 'Standing Desk',
      category: 'Furniture',
      images: ['https://example.com/img3.jpg'],
      value: '300',
      state: 'ACTIVE',
      currentBuildingId: 'building-2',
      currentLocationId: 'location-2',
      createdAt: new Date('2025-12-01'),
    },
    item2: {
      id: 'item-4',
      name: 'Standing Desk',
      category: 'Furniture',
      images: ['https://example.com/img4.jpg'],
      value: '299',
      state: 'ACTIVE',
      currentBuildingId: 'building-2',
      currentLocationId: 'location-3',
      createdAt: new Date('2025-12-15'),
    },
    confidence: 95,
    reasons: [
      {
        type: 'exact_name',
        description: 'Exact name match: "Standing Desk"',
        score: 95,
      },
    ],
  },
];

describe('DuplicatesList', () => {
  const user = userEvent.setup();

  beforeEach(() => {
    jest.clearAllMocks();
    mockLocalStorage.clear();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: {} }),
    });
  });

  describe('rendering', () => {
    it('renders nothing when duplicatePairs is empty', () => {
      const { container } = render(<DuplicatesList duplicatePairs={[]} />);
      expect(container).toBeEmptyDOMElement();
    });

    it('renders all duplicate pairs', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      expect(screen.getByText('Blue Backpack')).toBeInTheDocument();
      expect(screen.getByText('Blue Backpak')).toBeInTheDocument();
      expect(screen.getAllByText('Standing Desk')).toHaveLength(2);
    });

    it('renders confidence badges for each pair', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      expect(screen.getByText('85% match')).toBeInTheDocument();
      expect(screen.getByText('95% match')).toBeInTheDocument();
    });

    it('renders Review & Merge buttons for each pair', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      const mergeButtons = screen.getAllByRole('button', { name: /Review and merge/i });
      expect(mergeButtons).toHaveLength(2);
    });

    it('renders view detail links for each item', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      // 4 items total = 4 view links
      const viewLinks = screen.getAllByLabelText(/View .* details/);
      expect(viewLinks).toHaveLength(4);
    });

    it('displays item images when available', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      const images = screen.getAllByRole('img');
      // 3 items have images (item-1, item-3, item-4)
      expect(images.length).toBeGreaterThanOrEqual(3);
    });

    it('displays placeholder for items without images', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      // Blue Backpak (item-2) has no images
      const placeholders = screen.getAllByText('📦');
      expect(placeholders.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('accessibility', () => {
    it('has proper list role', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      expect(screen.getByRole('list')).toHaveAttribute(
        'aria-label',
        'Potential duplicate items'
      );
    });

    it('has minimum touch targets for buttons', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      const mergeButtons = screen.getAllByRole('button', { name: /Review and merge/i });
      mergeButtons.forEach((button) => {
        expect(button).toHaveClass('min-h-[44px]');
      });
    });

    it('has accessible labels for merge buttons', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      expect(
        screen.getByLabelText(/Review and merge Blue Backpack and Blue Backpak/i)
      ).toBeInTheDocument();
    });
  });

  describe('modal interaction', () => {
    it('opens merge modal when Review & Merge is clicked', async () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      const mergeButtons = screen.getAllByRole('button', { name: /Review and merge/i });
      await user.click(mergeButtons[0]);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });
    });

    it('shows item comparison in modal', async () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      const mergeButtons = screen.getAllByRole('button', { name: /Review and merge/i });
      await user.click(mergeButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Review Duplicate Items')).toBeInTheDocument();
        expect(screen.getByText('Item 1 (will survive)')).toBeInTheDocument();
        expect(screen.getByText('Item 2 (will be merged)')).toBeInTheDocument();
      });
    });
  });

  describe('dismiss functionality', () => {
    it('hides dismissed pairs', async () => {
      // Pre-populate localStorage with dismissed pair
      mockLocalStorage.setItem(
        'possessions_dismissed_duplicate_pairs',
        JSON.stringify([
          { item1Id: 'item-1', item2Id: 'item-2', dismissedAt: '2026-01-01T00:00:00Z' },
        ])
      );

      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      // First pair should be hidden
      expect(screen.queryByText('Blue Backpack')).not.toBeInTheDocument();
      expect(screen.queryByText('Blue Backpak')).not.toBeInTheDocument();

      // Second pair should still be visible
      expect(screen.getAllByText('Standing Desk')).toHaveLength(2);
    });

    it('shows completion message when all pairs are dismissed', async () => {
      // Dismiss both pairs
      mockLocalStorage.setItem(
        'possessions_dismissed_duplicate_pairs',
        JSON.stringify([
          { item1Id: 'item-1', item2Id: 'item-2', dismissedAt: '2026-01-01T00:00:00Z' },
          { item1Id: 'item-3', item2Id: 'item-4', dismissedAt: '2026-01-01T00:00:00Z' },
        ])
      );

      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      expect(screen.getByText('All duplicate pairs have been reviewed.')).toBeInTheDocument();
    });
  });

  describe('confidence badge styling', () => {
    it('applies high confidence styling for 90%+ match', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      const highConfidenceBadge = screen.getByText('95% match');
      expect(highConfidenceBadge).toHaveClass('bg-red-50', 'text-red-700');
    });

    it('applies medium confidence styling for 80-89% match', () => {
      render(<DuplicatesList duplicatePairs={mockDuplicatePairs} />);

      const mediumConfidenceBadge = screen.getByText('85% match');
      expect(mediumConfidenceBadge).toHaveClass('bg-orange-50', 'text-orange-700');
    });
  });
});

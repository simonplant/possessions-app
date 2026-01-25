/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { DashboardInsights, type DashboardInsightsProps } from '../DashboardInsights';
import { UserPreferencesProvider } from '@/contexts/UserPreferencesContext';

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

Object.defineProperty(window, 'localStorage', {
  value: mockLocalStorage,
});

const defaultProps: DashboardInsightsProps = {
  itemCount: 25,
  itemsInHomes: 15,
  itemsInStorage: 8,
  itemsUnlocated: 2,
  stateCounts: {
    ACTIVE: 20,
    STORED: 3,
    PACKED: 2,
  },
  topCategories: [
    ['Electronics', 10],
    ['Clothing', 8],
    ['Books', 7],
  ],
};

function renderWithProvider(props: Partial<DashboardInsightsProps> = {}) {
  return render(
    <UserPreferencesProvider>
      <DashboardInsights {...defaultProps} {...props} />
    </UserPreferencesProvider>
  );
}

describe('DashboardInsights', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
    jest.clearAllMocks();
  });

  describe('with zero items', () => {
    it('renders nothing when itemCount is 0', () => {
      const { container } = renderWithProvider({ itemCount: 0 });
      expect(container).toBeEmptyDOMElement();
    });
  });

  describe('location breakdown (always shown)', () => {
    it('renders location breakdown section', () => {
      renderWithProvider();
      expect(screen.getByText('Items by Location')).toBeInTheDocument();
    });

    it('shows items in homes', () => {
      renderWithProvider();
      expect(screen.getByText('In Homes')).toBeInTheDocument();
      expect(screen.getByText('15')).toBeInTheDocument();
    });

    it('shows items in storage', () => {
      renderWithProvider();
      expect(screen.getByText('In Storage')).toBeInTheDocument();
      expect(screen.getByText('8')).toBeInTheDocument();
    });

    it('shows unlocated items when present', () => {
      renderWithProvider({ itemsUnlocated: 5 });
      expect(screen.getByText('Unlocated')).toBeInTheDocument();
      expect(screen.getByText('5')).toBeInTheDocument();
    });

    it('hides unlocated section when there are none', () => {
      renderWithProvider({ itemsUnlocated: 0 });
      expect(screen.queryByText('Unlocated')).not.toBeInTheDocument();
    });
  });

  describe('simple density (< 10 items)', () => {
    it('does not show state badges for simple density', () => {
      renderWithProvider({ itemCount: 5 });
      expect(screen.queryByText('Items by State')).not.toBeInTheDocument();
    });

    it('does not show categories for simple density', () => {
      renderWithProvider({ itemCount: 5 });
      expect(screen.queryByText('Top Categories')).not.toBeInTheDocument();
    });

    it('shows expand button', () => {
      renderWithProvider({ itemCount: 5 });
      expect(screen.getByRole('button', { name: /show more insights/i })).toBeInTheDocument();
    });
  });

  describe('standard density (10-49 items)', () => {
    it('shows state badges for standard density', () => {
      renderWithProvider({ itemCount: 25 });
      expect(screen.getByText('Items by State')).toBeInTheDocument();
    });

    it('displays state counts as badges', () => {
      renderWithProvider({ itemCount: 25 });
      expect(screen.getByText(/active: 20/i)).toBeInTheDocument();
      expect(screen.getByText(/stored: 3/i)).toBeInTheDocument();
      expect(screen.getByText(/packed: 2/i)).toBeInTheDocument();
    });

    it('does not show categories for standard density', () => {
      renderWithProvider({ itemCount: 25 });
      expect(screen.queryByText('Top Categories')).not.toBeInTheDocument();
    });

    it('shows expand button', () => {
      renderWithProvider({ itemCount: 25 });
      expect(screen.getByRole('button', { name: /show more insights/i })).toBeInTheDocument();
    });
  });

  describe('full density (50+ items)', () => {
    it('shows all sections for full density', () => {
      renderWithProvider({ itemCount: 100 });
      expect(screen.getByText('Items by Location')).toBeInTheDocument();
      expect(screen.getByText('Items by State')).toBeInTheDocument();
      expect(screen.getByText('Top Categories')).toBeInTheDocument();
    });

    it('displays top categories with counts', () => {
      renderWithProvider({ itemCount: 100 });
      expect(screen.getByText('Electronics')).toBeInTheDocument();
      expect(screen.getByText('Clothing')).toBeInTheDocument();
      expect(screen.getByText('Books')).toBeInTheDocument();
    });

    it('does not show expand button for full density', () => {
      renderWithProvider({ itemCount: 100 });
      expect(screen.queryByRole('button', { name: /show more insights/i })).not.toBeInTheDocument();
    });
  });

  describe('manual expansion toggle', () => {
    it('expands to show all sections when clicking expand', async () => {
      const user = userEvent.setup();
      renderWithProvider({ itemCount: 5 });

      // Initially categories are hidden
      expect(screen.queryByText('Top Categories')).not.toBeInTheDocument();

      // Click expand
      await user.click(screen.getByRole('button', { name: /show more insights/i }));

      // Now categories should be visible
      expect(screen.getByText('Top Categories')).toBeInTheDocument();
    });

    it('shows collapse button after expanding', async () => {
      const user = userEvent.setup();
      renderWithProvider({ itemCount: 5 });

      await user.click(screen.getByRole('button', { name: /show more insights/i }));

      expect(screen.getByRole('button', { name: /show fewer insights/i })).toBeInTheDocument();
    });

    it('collapses sections when clicking collapse', async () => {
      const user = userEvent.setup();
      renderWithProvider({ itemCount: 5 });

      // Expand
      await user.click(screen.getByRole('button', { name: /show more insights/i }));
      expect(screen.getByText('Top Categories')).toBeInTheDocument();

      // Collapse
      await user.click(screen.getByRole('button', { name: /show fewer insights/i }));
      expect(screen.queryByText('Top Categories')).not.toBeInTheDocument();
    });
  });

  describe('accessibility', () => {
    it('has proper title structure', () => {
      renderWithProvider({ itemCount: 100 });
      expect(screen.getByText('Items by Location')).toBeInTheDocument();
      expect(screen.getByText('Items by State')).toBeInTheDocument();
      expect(screen.getByText('Top Categories')).toBeInTheDocument();
    });

    it('has aria labels on progress bars', () => {
      renderWithProvider();
      const homesProgress = screen.getByRole('progressbar', { name: /homes/i });
      expect(homesProgress).toHaveAttribute('aria-valuenow', '15');
      expect(homesProgress).toHaveAttribute('aria-valuemax', '25');
    });

    it('has section aria label', () => {
      renderWithProvider();
      expect(screen.getByLabelText(/inventory insights/i)).toBeInTheDocument();
    });
  });

  describe('edge cases', () => {
    it('handles empty state counts', () => {
      renderWithProvider({ itemCount: 25, stateCounts: {} });
      expect(screen.queryByText('Items by State')).not.toBeInTheDocument();
    });

    it('handles empty categories', () => {
      renderWithProvider({ itemCount: 100, topCategories: [] });
      expect(screen.queryByText('Top Categories')).not.toBeInTheDocument();
    });

    it('handles single category', () => {
      renderWithProvider({
        itemCount: 100,
        topCategories: [['Misc', 100]],
      });
      expect(screen.getByText('Misc')).toBeInTheDocument();
    });
  });
});

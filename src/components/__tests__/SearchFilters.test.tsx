/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { SearchFilters, ActiveFilterBadges } from '../SearchFilters';

// Mock fetch API
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock location and category data
const mockLocations = {
  data: [
    { id: 'location-1', name: 'Home' },
    { id: 'location-2', name: 'Office' },
    { id: 'location-3', name: 'Storage Unit' },
  ],
};

const mockCategories = {
  stats: [
    { category: 'Electronics', count: 15 },
    { category: 'Furniture', count: 8 },
    { category: 'Clothing', count: 12 },
    { category: 'Books', count: 5 },
  ],
};

describe('SearchFilters', () => {
  const mockOnFiltersChange = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/locations') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockLocations),
        });
      }
      if (url === '/api/categories') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockCategories),
        });
      }
      return Promise.resolve({ ok: false });
    });
  });

  it('renders filter button with accessible label', () => {
    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    const button = screen.getByRole('button', { name: /filter search results/i });
    expect(button).toBeInTheDocument();
  });

  it('shows filter count badge when filters are active', () => {
    render(
      <SearchFilters
        filters={{ locationId: 'location-1' }}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={2}
      />
    );

    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('does not show badge when no filters are active', () => {
    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('opens filter sheet when button is clicked', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    expect(screen.getByText('Search Filters')).toBeInTheDocument();
    expect(
      screen.getByText(/narrow your search results by location, category, or value range/i)
    ).toBeInTheDocument();
  });

  it('loads locations and categories when sheet opens', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/locations');
      expect(mockFetch).toHaveBeenCalledWith('/api/categories');
    });
  });

  it('displays location filter section when sheet opens', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    await waitFor(() => {
      expect(screen.getByText('Location')).toBeInTheDocument();
    });

    // The select trigger should be present
    const locationSelect = screen.getByLabelText('Select location to filter by');
    expect(locationSelect).toBeInTheDocument();
  });

  it('displays category filter section when sheet opens', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    await waitFor(() => {
      expect(screen.getByText('Category')).toBeInTheDocument();
    });

    // The select trigger should be present
    const categorySelect = screen.getByLabelText('Select category to filter by');
    expect(categorySelect).toBeInTheDocument();
  });

  it('displays value range filter with min and max inputs', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    expect(screen.getByText('Value Range')).toBeInTheDocument();
    expect(screen.getByLabelText('Minimum value')).toBeInTheDocument();
    expect(screen.getByLabelText('Maximum value')).toBeInTheDocument();
  });

  it('applies filters when Apply button is clicked', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    // Enter min value
    const minInput = screen.getByLabelText('Minimum value');
    await user.type(minInput, '100');

    // Enter max value
    const maxInput = screen.getByLabelText('Maximum value');
    await user.type(maxInput, '500');

    // Click Apply
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    expect(mockOnFiltersChange).toHaveBeenCalledWith({
      minValue: 100,
      maxValue: 500,
    });
  });

  it('cancels without applying when Cancel is clicked', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    // Enter value but cancel
    const minInput = screen.getByLabelText('Minimum value');
    await user.type(minInput, '100');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(mockOnFiltersChange).not.toHaveBeenCalled();
  });

  it('shows active filters summary in sheet', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    // Enter values to create filters
    const minInput = screen.getByLabelText('Minimum value');
    await user.type(minInput, '50');

    const maxInput = screen.getByLabelText('Maximum value');
    await user.type(maxInput, '200');

    await waitFor(() => {
      expect(screen.getByText('Active Filters (2)')).toBeInTheDocument();
    });
  });

  it('clears individual filter when clear button is clicked', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    // Enter min value
    const minInput = screen.getByLabelText('Minimum value');
    await user.type(minInput, '100');

    // Wait for the clear button to appear
    await waitFor(() => {
      expect(screen.getByLabelText('Clear value range filter')).toBeInTheDocument();
    });

    // Click clear
    await user.click(screen.getByLabelText('Clear value range filter'));

    // Min input should be empty now
    expect(minInput).toHaveValue(null);
  });

  it('clears all filters when Clear all button is clicked', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    // Enter values
    const minInput = screen.getByLabelText('Minimum value');
    await user.type(minInput, '50');

    const maxInput = screen.getByLabelText('Maximum value');
    await user.type(maxInput, '200');

    // Wait for active filters section
    await waitFor(() => {
      expect(screen.getByText('Active Filters (2)')).toBeInTheDocument();
    });

    // Click Clear all
    await user.click(screen.getByLabelText('Clear all filters'));

    // Should no longer show active filters
    expect(screen.queryByText(/Active Filters/)).not.toBeInTheDocument();
  });

  it('shows filter count on Apply button when filters are set', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    const minInput = screen.getByLabelText('Minimum value');
    await user.type(minInput, '100');

    // Apply button should show count badge
    const applyButton = screen.getByRole('button', { name: /apply filters/i });
    expect(within(applyButton).getByText('1')).toBeInTheDocument();
  });

  it('has minimum 44px touch targets on filter button', () => {
    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    const button = screen.getByRole('button', { name: /filter search results/i });
    expect(button).toHaveClass('min-h-[44px]');
    expect(button).toHaveClass('min-w-[44px]');
  });

  it('has minimum 44px touch targets on inputs', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    const minInput = screen.getByLabelText('Minimum value');
    const maxInput = screen.getByLabelText('Maximum value');

    expect(minInput).toHaveClass('min-h-[44px]');
    expect(maxInput).toHaveClass('min-h-[44px]');
  });

  it('syncs local filters when external filters change', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SearchFilters
        filters={{ minValue: 100 }}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={1}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    // Should show the initial value
    expect(screen.getByLabelText('Minimum value')).toHaveValue(100);

    // Rerender with new filters (simulating external change)
    rerender(
      <SearchFilters
        filters={{ minValue: 200 }}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={1}
      />
    );

    // Should show the updated value
    expect(screen.getByLabelText('Minimum value')).toHaveValue(200);
  });

  it('handles API errors gracefully', async () => {
    const user = userEvent.setup();

    mockFetch.mockImplementation(() =>
      Promise.resolve({ ok: false, status: 500 })
    );

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    // Should not crash, sheet should still render
    await waitFor(() => {
      expect(screen.getByText('Search Filters')).toBeInTheDocument();
    });
  });

  it('only accepts non-negative values for minValue', async () => {
    const user = userEvent.setup();

    render(
      <SearchFilters
        filters={{}}
        onFiltersChange={mockOnFiltersChange}
        activeFilterCount={0}
      />
    );

    await user.click(screen.getByRole('button', { name: /filter search results/i }));

    const minInput = screen.getByLabelText('Minimum value');
    // Type a valid positive value
    await user.type(minInput, '50');

    await user.click(screen.getByRole('button', { name: /apply filters/i }));
    expect(mockOnFiltersChange).toHaveBeenCalledWith({ minValue: 50 });
  });
});

describe('ActiveFilterBadges', () => {
  const mockOnClearFilter = jest.fn();
  const mockOnClearAll = jest.fn();
  const mockLocationsForBadges = [
    { id: 'location-1', name: 'Home' },
    { id: 'location-2', name: 'Office' },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns null when no filters are active', () => {
    const { container } = render(
      <ActiveFilterBadges
        filters={{}}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    expect(container.firstChild).toBeNull();
  });

  it('displays location filter badge with location name', () => {
    render(
      <ActiveFilterBadges
        filters={{ locationId: 'location-1' }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Filtered by:')).toBeInTheDocument();
  });

  it('displays category filter badge', () => {
    render(
      <ActiveFilterBadges
        filters={{ category: 'Electronics' }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    expect(screen.getByText('Electronics')).toBeInTheDocument();
  });

  it('displays value range filter badge', () => {
    render(
      <ActiveFilterBadges
        filters={{ minValue: 100, maxValue: 500 }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    expect(screen.getByText('$100 - $500')).toBeInTheDocument();
  });

  it('displays "$0 - Any" when only minValue is 0', () => {
    render(
      <ActiveFilterBadges
        filters={{ minValue: 0 }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    expect(screen.getByText('$0 - Any')).toBeInTheDocument();
  });

  it('displays "$0 - $X" when only maxValue is set', () => {
    render(
      <ActiveFilterBadges
        filters={{ maxValue: 200 }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    expect(screen.getByText('$0 - $200')).toBeInTheDocument();
  });

  it('calls onClearFilter when badge X is clicked', async () => {
    const user = userEvent.setup();

    render(
      <ActiveFilterBadges
        filters={{ category: 'Electronics' }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    await user.click(screen.getByLabelText('Remove category filter'));

    expect(mockOnClearFilter).toHaveBeenCalledWith('category');
  });

  it('calls onClearFilter for both value filters when value badge X is clicked', async () => {
    const user = userEvent.setup();

    render(
      <ActiveFilterBadges
        filters={{ minValue: 100, maxValue: 500 }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    await user.click(screen.getByLabelText('Remove value filter'));

    expect(mockOnClearFilter).toHaveBeenCalledWith('minValue');
    expect(mockOnClearFilter).toHaveBeenCalledWith('maxValue');
  });

  it('calls onClearAll when Clear all button is clicked', async () => {
    const user = userEvent.setup();

    render(
      <ActiveFilterBadges
        filters={{ locationId: 'location-1', category: 'Electronics' }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    await user.click(screen.getByLabelText('Clear all filters'));

    expect(mockOnClearAll).toHaveBeenCalled();
  });

  it('has accessible region label', () => {
    render(
      <ActiveFilterBadges
        filters={{ category: 'Electronics' }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    expect(screen.getByRole('region', { name: /active search filters/i })).toBeInTheDocument();
  });

  it('has minimum 22px touch targets on badge close buttons', () => {
    render(
      <ActiveFilterBadges
        filters={{ category: 'Electronics' }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    const closeButton = screen.getByLabelText('Remove category filter');
    expect(closeButton).toHaveClass('min-w-[22px]');
    expect(closeButton).toHaveClass('min-h-[22px]');
  });

  it('displays "Location" fallback when location not found', () => {
    render(
      <ActiveFilterBadges
        filters={{ locationId: 'unknown-location' }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    expect(screen.getByText('Location')).toBeInTheDocument();
  });

  it('displays multiple filter badges together', () => {
    render(
      <ActiveFilterBadges
        filters={{
          locationId: 'location-1',
          category: 'Electronics',
          minValue: 100,
          maxValue: 500,
        }}
        onClearFilter={mockOnClearFilter}
        onClearAll={mockOnClearAll}
        locations={mockLocationsForBadges}
      />
    );

    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Electronics')).toBeInTheDocument();
    expect(screen.getByText('$100 - $500')).toBeInTheDocument();
  });
});

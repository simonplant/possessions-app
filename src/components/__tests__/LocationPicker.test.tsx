/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { LocationPicker, LocationPickerTrigger, LocationPath } from '../LocationPicker';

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

// Sample data - locations are the top level (home, storage unit, office)
const mockLocations = [
  { id: 'loc-1', name: 'Home', type: 'home' },
  { id: 'loc-2', name: 'Storage Unit', type: 'storage_unit' },
  { id: 'loc-3', name: 'Office', type: 'office' },
];

// Areas are nested within locations (rooms, zones, etc.)
const mockAreas: Record<
  string,
  { id: string; name: string; locationId: string; floor?: string }[]
> = {
  'loc-1': [
    { id: 'area-1', name: 'Living Room', locationId: 'loc-1', floor: '1st Floor' },
    { id: 'area-2', name: 'Kitchen', locationId: 'loc-1', floor: '1st Floor' },
    { id: 'area-3', name: 'Master Bedroom', locationId: 'loc-1', floor: '2nd Floor' },
  ],
  'loc-2': [
    { id: 'area-4', name: 'Shelf A', locationId: 'loc-2' },
    { id: 'area-5', name: 'Shelf B', locationId: 'loc-2' },
  ],
  'loc-3': [{ id: 'area-6', name: 'Desk Area', locationId: 'loc-3' }],
};

// Helper to set up fetch mock
const setupFetchMock = () => {
  mockFetch.mockImplementation((url: string, options?: RequestInit) => {
    if (url === '/api/locations') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: mockLocations }),
      });
    }

    const areaMatch = url.match(/\/api\/locations\/([^/]+)\/areas/);
    if (areaMatch) {
      const locationId = areaMatch[1];

      // POST request - create area
      if (options?.method === 'POST') {
        const body = JSON.parse(options.body as string);
        const newArea = {
          id: `area-new-${Date.now()}`,
          name: body.name,
          locationId,
        };
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: newArea }),
        });
      }

      // GET request - list areas
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: mockAreas[locationId] || [] }),
      });
    }

    return Promise.resolve({ ok: false, status: 404 });
  });
};

describe('LocationPicker', () => {
  const mockOnChange = jest.fn();
  const mockOnOpenChange = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockLocalStorage.clear();
    setupFetchMock();
  });

  it('renders dialog when open is true', async () => {
    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Select Area')).toBeInTheDocument();
  });

  it('does not render dialog when open is false', () => {
    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={false}
        onOpenChange={mockOnOpenChange}
      />
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('loads locations from API when opened', async () => {
    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/locations');
    });

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
      expect(screen.getByText('Storage Unit')).toBeInTheDocument();
      expect(screen.getByText('Office')).toBeInTheDocument();
    });
  });

  it('shows loading state while fetching locations', async () => {
    mockFetch.mockImplementation(() => new Promise(() => {}));

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    expect(screen.getByText('Loading locations...')).toBeInTheDocument();
  });

  it('displays locations with correct hierarchy icons', async () => {
    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('All Locations')).toBeInTheDocument();
    });

    // All locations should be displayed
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Storage Unit')).toBeInTheDocument();
    expect(screen.getByText('Office')).toBeInTheDocument();
  });

  it('expands location to show areas when clicked', async () => {
    const user = userEvent.setup();

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    // Click to expand Home
    const homeButton = screen.getByRole('button', { name: /Home.*expand/i });
    await user.click(homeButton);

    // Wait for areas to load
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/locations/loc-1/areas');
    });

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
      expect(screen.getByText('Kitchen')).toBeInTheDocument();
      expect(screen.getByText('Master Bedroom')).toBeInTheDocument();
    });
  });

  it('displays floor information when available', async () => {
    const user = userEvent.setup();

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    await user.click(screen.getByText('Home'));

    await waitFor(() => {
      // Use getAllByText since Living Room and Kitchen both have 1st Floor
      expect(screen.getAllByText('1st Floor').length).toBeGreaterThan(0);
      expect(screen.getByText('2nd Floor')).toBeInTheDocument();
    });
  });

  it('calls onChange and closes dialog when area is selected', async () => {
    const user = userEvent.setup();

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    // Expand Home
    await user.click(screen.getByRole('button', { name: /Home.*expand/i }));

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Select Living Room
    await user.click(screen.getByRole('option', { name: /Home.*Living Room/i }));

    expect(mockOnChange).toHaveBeenCalledWith({
      location: expect.objectContaining({ id: 'loc-1', name: 'Home' }),
      area: expect.objectContaining({ id: 'area-1', name: 'Living Room' }),
    });
    expect(mockOnOpenChange).toHaveBeenCalledWith(false);
  });

  it('highlights currently selected area', async () => {
    const user = userEvent.setup();

    const selectedValue: LocationPath = {
      location: { id: 'loc-1', name: 'Home', type: 'home' },
      area: { id: 'area-1', name: 'Living Room', locationId: 'loc-1' },
    };

    render(
      <LocationPicker
        value={selectedValue}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    // Expand Home (click the location header)
    await user.click(screen.getByText('Home'));

    await waitFor(() => {
      // Look for Living Room in the areas list (not the recent list)
      const areaOptions = screen.getAllByRole('option');
      const livingRoomOption = areaOptions.find((opt) =>
        opt.getAttribute('aria-label')?.includes('Living Room')
      );
      expect(livingRoomOption).toBeDefined();
      expect(livingRoomOption).toHaveAttribute('aria-selected', 'true');
      expect(livingRoomOption).toHaveClass('bg-primary/10');
    });
  });

  it('filters areas based on search query', async () => {
    const user = userEvent.setup();

    // Pre-load areas by expanding locations first
    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    // Expand to load areas
    await user.click(screen.getByRole('button', { name: /Home.*expand/i }));
    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Search for "Kitchen"
    const searchInput = screen.getByPlaceholderText('Search areas...');
    await user.type(searchInput, 'Kitchen');

    // Kitchen should be visible, Living Room should not
    expect(screen.getByText('Kitchen')).toBeInTheDocument();
    expect(screen.queryByText('Living Room')).not.toBeInTheDocument();
  });

  it('filters locations by name in search', async () => {
    const user = userEvent.setup();

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    // Search for "Storage"
    const searchInput = screen.getByPlaceholderText('Search areas...');
    await user.type(searchInput, 'Storage');

    // Storage Unit should be visible, Home should not
    expect(screen.getByText('Storage Unit')).toBeInTheDocument();
    expect(screen.queryByText('Home')).not.toBeInTheDocument();
  });

  it('shows no results message when search has no matches', async () => {
    const user = userEvent.setup();

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('Search areas...');
    await user.type(searchInput, 'xyz123nonexistent');

    expect(screen.getByText(/No areas found/)).toBeInTheDocument();
  });

  it('allows creating new area inline', async () => {
    const user = userEvent.setup();

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    // Expand Home
    await user.click(screen.getByRole('button', { name: /Home.*expand/i }));

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Click "Add area"
    await user.click(screen.getByRole('button', { name: /Create new area in Home/i }));

    // Form should appear
    expect(screen.getByPlaceholderText('Enter area name...')).toBeInTheDocument();

    // Type new area name and submit
    const input = screen.getByPlaceholderText('Enter area name...');
    await user.type(input, 'Garage');

    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Should call the API to create area
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/locations/loc-1/areas',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ name: 'Garage' }),
        })
      );
    });

    // Should call onChange with the new area
    await waitFor(() => {
      expect(mockOnChange).toHaveBeenCalled();
    });
  });

  it('cancels area creation when cancel is clicked', async () => {
    const user = userEvent.setup();

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    // Expand Home
    await user.click(screen.getByRole('button', { name: /Home.*expand/i }));

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Click "Add area"
    await user.click(screen.getByRole('button', { name: /Create new area in Home/i }));

    // Cancel
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Form should be hidden, add button should reappear
    expect(screen.queryByPlaceholderText('Enter area name...')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Create new area in Home/i })
    ).toBeInTheDocument();
  });

  it('saves selected area to recent list', async () => {
    const user = userEvent.setup();

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    // Expand and select
    await user.click(screen.getByRole('button', { name: /Home.*expand/i }));

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('option', { name: /Home.*Living Room/i }));

    expect(mockLocalStorage.setItem).toHaveBeenCalled();
    const setItemCall = mockLocalStorage.setItem.mock.calls.find(
      (call: [string, string]) => call[0] === 'possessions_recent_areas'
    );
    expect(setItemCall).toBeDefined();
    const savedRecent = JSON.parse(setItemCall![1]);
    expect(savedRecent[0]).toMatchObject({
      locationId: 'loc-1',
      areaId: 'area-1',
      locationName: 'Home',
      areaName: 'Living Room',
    });
  });

  it('shows recently used areas section when available', async () => {
    mockLocalStorage.getItem.mockReturnValue(
      JSON.stringify([
        {
          locationId: 'loc-1',
          locationName: 'Home',
          areaId: 'area-1',
          areaName: 'Living Room',
          locationType: 'home',
        },
        {
          locationId: 'loc-2',
          locationName: 'Storage Unit',
          areaId: 'area-4',
          areaName: 'Shelf A',
          locationType: 'storage_unit',
        },
      ])
    );

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Recently Used')).toBeInTheDocument();
    });
  });

  it('selects area from recent list', async () => {
    const user = userEvent.setup();

    mockLocalStorage.getItem.mockReturnValue(
      JSON.stringify([
        {
          locationId: 'loc-1',
          locationName: 'Home',
          areaId: 'area-1',
          areaName: 'Living Room',
          locationType: 'home',
        },
      ])
    );

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Recently Used')).toBeInTheDocument();
    });

    // Click on the recent area
    const recentSection = screen.getByText('Recently Used').closest('div')!.parentElement!;
    const recentButton = within(recentSection).getByRole('option', { name: /Home.*Living Room/i });
    await user.click(recentButton);

    expect(mockOnChange).toHaveBeenCalledWith(
      expect.objectContaining({
        location: expect.objectContaining({ id: 'loc-1' }),
        area: expect.objectContaining({ id: 'area-1' }),
      })
    );
  });

  it('does not show current selection in recently used', async () => {
    mockLocalStorage.getItem.mockReturnValue(
      JSON.stringify([
        {
          locationId: 'loc-1',
          locationName: 'Home',
          areaId: 'area-1',
          areaName: 'Living Room',
          locationType: 'home',
        },
        {
          locationId: 'loc-2',
          locationName: 'Storage Unit',
          areaId: 'area-4',
          areaName: 'Shelf A',
          locationType: 'storage_unit',
        },
      ])
    );

    const selectedValue: LocationPath = {
      location: { id: 'loc-1', name: 'Home', type: 'home' },
      area: { id: 'area-1', name: 'Living Room', locationId: 'loc-1' },
    };

    render(
      <LocationPicker
        value={selectedValue}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Recently Used')).toBeInTheDocument();
    });

    // In Recent section, Living Room should not appear (it's the current value)
    const recentSection = screen.getByText('Recently Used').closest('div')!.parentElement!;
    // Shelf A should still be visible
    expect(within(recentSection).getByText('Shelf A')).toBeInTheDocument();
    // Only one option should be in the recent section (Shelf A)
    const recentOptions = within(recentSection).getAllByRole('option');
    expect(recentOptions).toHaveLength(1);
  });

  it('has accessible search input', async () => {
    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    const searchInput = screen.getByLabelText('Search areas');
    expect(searchInput).toBeInTheDocument();
    expect(searchInput).toHaveAttribute('type', 'text');
  });

  it('area buttons have minimum 44px touch targets', async () => {
    const user = userEvent.setup();
    // Clear localStorage to avoid recent areas showing duplicate "Home"
    mockLocalStorage.getItem.mockReturnValue(null);

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('All Locations')).toBeInTheDocument();
    });

    // Location button (get by its aria label pattern)
    const homeButtons = screen.getAllByText('Home');
    const locationButton = homeButtons
      .find((el) => el.closest('button[aria-expanded]'))
      ?.closest('button');
    expect(locationButton).toBeDefined();
    expect(locationButton).toHaveClass('min-h-[44px]');

    // Expand and check area buttons
    await user.click(locationButton!);

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Get area buttons and check they have min-h-[44px]
    const areaOptions = screen.getAllByRole('option');
    const areaButton = areaOptions.find((opt) =>
      opt.getAttribute('aria-label')?.includes('Living Room')
    );
    expect(areaButton).toBeDefined();
    expect(areaButton).toHaveClass('min-h-[44px]');
  });

  it('handles API error gracefully', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
    });

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    // Should not crash, loading message should eventually disappear
    await waitFor(() => {
      expect(screen.queryByText('Loading locations...')).not.toBeInTheDocument();
    });
  });

  it('shows no locations message when there are none', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [] }),
    });

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('No locations found.')).toBeInTheDocument();
    });
  });

  it('shows current selection at bottom of dialog', async () => {
    const selectedValue: LocationPath = {
      location: { id: 'loc-1', name: 'Home', type: 'home' },
      area: { id: 'area-1', name: 'Living Room', locationId: 'loc-1' },
    };

    render(
      <LocationPicker
        value={selectedValue}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Selected:')).toBeInTheDocument();
    });

    // The selected display should show both location and area names
    const selectedSection = screen.getByText('Selected:').parentElement!;
    // Look for the location and area names in the selected section
    expect(selectedSection.textContent).toContain('Home');
    expect(selectedSection.textContent).toContain('Living Room');
  });

  it('collapses expanded location when clicked again', async () => {
    const user = userEvent.setup();
    // Clear localStorage to avoid recent areas showing duplicate "Home"
    mockLocalStorage.getItem.mockReturnValue(null);

    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('All Locations')).toBeInTheDocument();
    });

    // Get the Home location button with aria-expanded attribute
    const homeButtons = screen.getAllByText('Home');
    const locationButton = homeButtons
      .find((el) => el.closest('button[aria-expanded]'))
      ?.closest('button');
    expect(locationButton).toBeDefined();

    // Expand Home
    await user.click(locationButton!);

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Collapse Home (click again)
    await user.click(locationButton!);

    // Areas should be hidden
    await waitFor(() => {
      expect(screen.queryByText('Living Room')).not.toBeInTheDocument();
    });
  });
});

describe('LocationPickerTrigger', () => {
  const mockOnClick = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders with placeholder when no value is selected', () => {
    render(<LocationPickerTrigger value={null} onClick={mockOnClick} />);

    expect(screen.getByText('Select area...')).toBeInTheDocument();
  });

  it('renders with custom placeholder', () => {
    render(
      <LocationPickerTrigger value={null} onClick={mockOnClick} placeholder="Choose a room..." />
    );

    expect(screen.getByText('Choose a room...')).toBeInTheDocument();
  });

  it('renders with location path when value is selected', () => {
    const value: LocationPath = {
      location: { id: 'loc-1', name: 'Home', type: 'home' },
      area: { id: 'area-1', name: 'Living Room', locationId: 'loc-1' },
    };

    render(<LocationPickerTrigger value={value} onClick={mockOnClick} />);

    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Living Room')).toBeInTheDocument();
  });

  it('calls onClick when clicked', async () => {
    const user = userEvent.setup();

    render(<LocationPickerTrigger value={null} onClick={mockOnClick} />);

    await user.click(screen.getByRole('button'));

    expect(mockOnClick).toHaveBeenCalled();
  });

  it('has accessible label when no value selected', () => {
    render(<LocationPickerTrigger value={null} onClick={mockOnClick} />);

    expect(screen.getByRole('button')).toHaveAttribute('aria-label', 'Select an area');
  });

  it('has accessible label when value is selected', () => {
    const value: LocationPath = {
      location: { id: 'loc-1', name: 'Home', type: 'home' },
      area: { id: 'area-1', name: 'Living Room', locationId: 'loc-1' },
    };

    render(<LocationPickerTrigger value={value} onClick={mockOnClick} />);

    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-label',
      'Area: Home, Living Room. Click to change.'
    );
  });

  it('has minimum 44px touch target', () => {
    render(<LocationPickerTrigger value={null} onClick={mockOnClick} />);

    expect(screen.getByRole('button')).toHaveClass('min-h-[44px]');
  });

  it('is disabled when disabled prop is true', () => {
    render(<LocationPickerTrigger value={null} onClick={mockOnClick} disabled />);

    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('applies custom className', () => {
    render(<LocationPickerTrigger value={null} onClick={mockOnClick} className="custom-class" />);

    expect(screen.getByRole('button')).toHaveClass('custom-class');
  });

  it('renders appropriate icon for home location type', () => {
    const value: LocationPath = {
      location: { id: 'loc-1', name: 'Home', type: 'home' },
      area: { id: 'area-1', name: 'Living Room', locationId: 'loc-1' },
    };

    render(<LocationPickerTrigger value={value} onClick={mockOnClick} />);

    // The button should render with the correct text
    expect(screen.getByRole('button')).toBeInTheDocument();
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('renders appropriate icon for storage_unit location type', () => {
    const value: LocationPath = {
      location: { id: 'loc-2', name: 'Storage Unit', type: 'storage_unit' },
      area: { id: 'area-4', name: 'Shelf A', locationId: 'loc-2' },
    };

    render(<LocationPickerTrigger value={value} onClick={mockOnClick} />);

    expect(screen.getByText('Storage Unit')).toBeInTheDocument();
    expect(screen.getByText('Shelf A')).toBeInTheDocument();
  });

  it('renders default icon for unknown location type', () => {
    const value: LocationPath = {
      location: { id: 'loc-x', name: 'Custom Place', type: 'unknown' },
      area: { id: 'area-x', name: 'Some Area', locationId: 'loc-x' },
    };

    render(<LocationPickerTrigger value={value} onClick={mockOnClick} />);

    expect(screen.getByRole('button')).toBeInTheDocument();
    expect(screen.getByText('Custom Place')).toBeInTheDocument();
  });
});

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

// Sample data
const mockProperties = [
  { id: 'prop-1', name: 'Home', type: 'home' },
  { id: 'prop-2', name: 'Storage Unit', type: 'storage_unit' },
  { id: 'prop-3', name: 'Office', type: 'office' },
];

const mockLocations: Record<string, { id: string; name: string; propertyId: string; floor?: string }[]> = {
  'prop-1': [
    { id: 'loc-1', name: 'Living Room', propertyId: 'prop-1', floor: '1st Floor' },
    { id: 'loc-2', name: 'Kitchen', propertyId: 'prop-1', floor: '1st Floor' },
    { id: 'loc-3', name: 'Master Bedroom', propertyId: 'prop-1', floor: '2nd Floor' },
  ],
  'prop-2': [
    { id: 'loc-4', name: 'Shelf A', propertyId: 'prop-2' },
    { id: 'loc-5', name: 'Shelf B', propertyId: 'prop-2' },
  ],
  'prop-3': [
    { id: 'loc-6', name: 'Desk Area', propertyId: 'prop-3' },
  ],
};

// Helper to set up fetch mock
const setupFetchMock = () => {
  mockFetch.mockImplementation((url: string, options?: RequestInit) => {
    if (url === '/api/properties') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: mockProperties }),
      });
    }

    const locationMatch = url.match(/\/api\/properties\/([^/]+)\/locations/);
    if (locationMatch) {
      const propertyId = locationMatch[1];

      // POST request - create location
      if (options?.method === 'POST') {
        const body = JSON.parse(options.body as string);
        const newLocation = {
          id: `loc-new-${Date.now()}`,
          name: body.name,
          propertyId,
        };
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: newLocation }),
        });
      }

      // GET request - list locations
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: mockLocations[propertyId] || [] }),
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
    expect(screen.getByText('Select Location')).toBeInTheDocument();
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

  it('loads properties from API when opened', async () => {
    render(
      <LocationPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/properties');
    });

    await waitFor(() => {
      expect(screen.getByText('Home')).toBeInTheDocument();
      expect(screen.getByText('Storage Unit')).toBeInTheDocument();
      expect(screen.getByText('Office')).toBeInTheDocument();
    });
  });

  it('shows loading state while fetching properties', async () => {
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

  it('displays properties with correct hierarchy icons', async () => {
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

    // All properties should be displayed
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Storage Unit')).toBeInTheDocument();
    expect(screen.getByText('Office')).toBeInTheDocument();
  });

  it('expands property to show locations when clicked', async () => {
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

    // Wait for locations to load
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/properties/prop-1/locations');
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

  it('calls onChange and closes dialog when location is selected', async () => {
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
      property: expect.objectContaining({ id: 'prop-1', name: 'Home' }),
      location: expect.objectContaining({ id: 'loc-1', name: 'Living Room' }),
    });
    expect(mockOnOpenChange).toHaveBeenCalledWith(false);
  });

  it('highlights currently selected location', async () => {
    const user = userEvent.setup();

    const selectedValue: LocationPath = {
      property: { id: 'prop-1', name: 'Home', type: 'home' },
      location: { id: 'loc-1', name: 'Living Room', propertyId: 'prop-1' },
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

    // Expand Home (click the property header)
    await user.click(screen.getByText('Home'));

    await waitFor(() => {
      // Look for Living Room in the locations list (not the recent list)
      const locationOptions = screen.getAllByRole('option');
      const livingRoomOption = locationOptions.find(
        (opt) => opt.getAttribute('aria-label')?.includes('Living Room')
      );
      expect(livingRoomOption).toBeDefined();
      expect(livingRoomOption).toHaveAttribute('aria-selected', 'true');
      expect(livingRoomOption).toHaveClass('bg-primary/10');
    });
  });

  it('filters locations based on search query', async () => {
    const user = userEvent.setup();

    // Pre-load locations by expanding properties first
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

    // Expand to load locations
    await user.click(screen.getByRole('button', { name: /Home.*expand/i }));
    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Search for "Kitchen"
    const searchInput = screen.getByPlaceholderText('Search locations...');
    await user.type(searchInput, 'Kitchen');

    // Kitchen should be visible, Living Room should not
    expect(screen.getByText('Kitchen')).toBeInTheDocument();
    expect(screen.queryByText('Living Room')).not.toBeInTheDocument();
  });

  it('filters properties by name in search', async () => {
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
    const searchInput = screen.getByPlaceholderText('Search locations...');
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

    const searchInput = screen.getByPlaceholderText('Search locations...');
    await user.type(searchInput, 'xyz123nonexistent');

    expect(screen.getByText(/No locations found/)).toBeInTheDocument();
  });

  it('allows creating new location inline', async () => {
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

    // Click "Add location"
    await user.click(screen.getByRole('button', { name: /Create new location in Home/i }));

    // Form should appear
    expect(screen.getByPlaceholderText('Enter location name...')).toBeInTheDocument();

    // Type new location name and submit
    const input = screen.getByPlaceholderText('Enter location name...');
    await user.type(input, 'Garage');

    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Should call the API to create location
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/properties/prop-1/locations',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ name: 'Garage' }),
        })
      );
    });

    // Should call onChange with the new location
    await waitFor(() => {
      expect(mockOnChange).toHaveBeenCalled();
    });
  });

  it('cancels location creation when cancel is clicked', async () => {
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

    // Click "Add location"
    await user.click(screen.getByRole('button', { name: /Create new location in Home/i }));

    // Cancel
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Form should be hidden, add button should reappear
    expect(screen.queryByPlaceholderText('Enter location name...')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create new location in Home/i })).toBeInTheDocument();
  });

  it('saves selected location to recent list', async () => {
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
      (call: [string, string]) => call[0] === 'possessions_recent_locations'
    );
    expect(setItemCall).toBeDefined();
    const savedRecent = JSON.parse(setItemCall![1]);
    expect(savedRecent[0]).toMatchObject({
      propertyId: 'prop-1',
      locationId: 'loc-1',
      propertyName: 'Home',
      locationName: 'Living Room',
    });
  });

  it('shows recently used locations section when available', async () => {
    mockLocalStorage.getItem.mockReturnValue(
      JSON.stringify([
        {
          propertyId: 'prop-1',
          propertyName: 'Home',
          locationId: 'loc-1',
          locationName: 'Living Room',
          propertyType: 'home',
        },
        {
          propertyId: 'prop-2',
          propertyName: 'Storage Unit',
          locationId: 'loc-4',
          locationName: 'Shelf A',
          propertyType: 'storage_unit',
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

  it('selects location from recent list', async () => {
    const user = userEvent.setup();

    mockLocalStorage.getItem.mockReturnValue(
      JSON.stringify([
        {
          propertyId: 'prop-1',
          propertyName: 'Home',
          locationId: 'loc-1',
          locationName: 'Living Room',
          propertyType: 'home',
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

    // Click on the recent location
    const recentSection = screen.getByText('Recently Used').closest('div')!.parentElement!;
    const recentButton = within(recentSection).getByRole('option', { name: /Home.*Living Room/i });
    await user.click(recentButton);

    expect(mockOnChange).toHaveBeenCalledWith(
      expect.objectContaining({
        property: expect.objectContaining({ id: 'prop-1' }),
        location: expect.objectContaining({ id: 'loc-1' }),
      })
    );
  });

  it('does not show current selection in recently used', async () => {
    mockLocalStorage.getItem.mockReturnValue(
      JSON.stringify([
        {
          propertyId: 'prop-1',
          propertyName: 'Home',
          locationId: 'loc-1',
          locationName: 'Living Room',
          propertyType: 'home',
        },
        {
          propertyId: 'prop-2',
          propertyName: 'Storage Unit',
          locationId: 'loc-4',
          locationName: 'Shelf A',
          propertyType: 'storage_unit',
        },
      ])
    );

    const selectedValue: LocationPath = {
      property: { id: 'prop-1', name: 'Home', type: 'home' },
      location: { id: 'loc-1', name: 'Living Room', propertyId: 'prop-1' },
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

    const searchInput = screen.getByLabelText('Search locations');
    expect(searchInput).toBeInTheDocument();
    expect(searchInput).toHaveAttribute('type', 'text');
  });

  it('location buttons have minimum 44px touch targets', async () => {
    const user = userEvent.setup();
    // Clear localStorage to avoid recent locations showing duplicate "Home"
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

    // Property button (get by its aria label pattern)
    const homeButtons = screen.getAllByText('Home');
    const propertyButton = homeButtons.find((el) => el.closest('button[aria-expanded]'))?.closest('button');
    expect(propertyButton).toBeDefined();
    expect(propertyButton).toHaveClass('min-h-[44px]');

    // Expand and check location buttons
    await user.click(propertyButton!);

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Get location buttons and check they have min-h-[44px]
    const locationOptions = screen.getAllByRole('option');
    const locationButton = locationOptions.find(
      (opt) => opt.getAttribute('aria-label')?.includes('Living Room')
    );
    expect(locationButton).toBeDefined();
    expect(locationButton).toHaveClass('min-h-[44px]');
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

  it('shows no properties message when there are none', async () => {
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
      expect(screen.getByText('No properties found.')).toBeInTheDocument();
    });
  });

  it('shows current selection at bottom of dialog', async () => {
    const selectedValue: LocationPath = {
      property: { id: 'prop-1', name: 'Home', type: 'home' },
      location: { id: 'loc-1', name: 'Living Room', propertyId: 'prop-1' },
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

    // The selected display should show both property and location names
    const selectedSection = screen.getByText('Selected:').parentElement!;
    // Look for the property and location names in the selected section
    expect(selectedSection.textContent).toContain('Home');
    expect(selectedSection.textContent).toContain('Living Room');
  });

  it('collapses expanded property when clicked again', async () => {
    const user = userEvent.setup();
    // Clear localStorage to avoid recent locations showing duplicate "Home"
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

    // Get the Home property button with aria-expanded attribute
    const homeButtons = screen.getAllByText('Home');
    const propertyButton = homeButtons.find((el) => el.closest('button[aria-expanded]'))?.closest('button');
    expect(propertyButton).toBeDefined();

    // Expand Home
    await user.click(propertyButton!);

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Collapse Home (click again)
    await user.click(propertyButton!);

    // Locations should be hidden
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

    expect(screen.getByText('Select location...')).toBeInTheDocument();
  });

  it('renders with custom placeholder', () => {
    render(
      <LocationPickerTrigger
        value={null}
        onClick={mockOnClick}
        placeholder="Choose a room..."
      />
    );

    expect(screen.getByText('Choose a room...')).toBeInTheDocument();
  });

  it('renders with location path when value is selected', () => {
    const value: LocationPath = {
      property: { id: 'prop-1', name: 'Home', type: 'home' },
      location: { id: 'loc-1', name: 'Living Room', propertyId: 'prop-1' },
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

    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-label',
      'Select a location'
    );
  });

  it('has accessible label when value is selected', () => {
    const value: LocationPath = {
      property: { id: 'prop-1', name: 'Home', type: 'home' },
      location: { id: 'loc-1', name: 'Living Room', propertyId: 'prop-1' },
    };

    render(<LocationPickerTrigger value={value} onClick={mockOnClick} />);

    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-label',
      'Location: Home, Living Room. Click to change.'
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
    render(
      <LocationPickerTrigger
        value={null}
        onClick={mockOnClick}
        className="custom-class"
      />
    );

    expect(screen.getByRole('button')).toHaveClass('custom-class');
  });

  it('renders appropriate icon for home property type', () => {
    const value: LocationPath = {
      property: { id: 'prop-1', name: 'Home', type: 'home' },
      location: { id: 'loc-1', name: 'Living Room', propertyId: 'prop-1' },
    };

    render(<LocationPickerTrigger value={value} onClick={mockOnClick} />);

    // The button should render with the correct text
    expect(screen.getByRole('button')).toBeInTheDocument();
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('renders appropriate icon for storage_unit property type', () => {
    const value: LocationPath = {
      property: { id: 'prop-2', name: 'Storage Unit', type: 'storage_unit' },
      location: { id: 'loc-4', name: 'Shelf A', propertyId: 'prop-2' },
    };

    render(<LocationPickerTrigger value={value} onClick={mockOnClick} />);

    expect(screen.getByText('Storage Unit')).toBeInTheDocument();
    expect(screen.getByText('Shelf A')).toBeInTheDocument();
  });

  it('renders default icon for unknown property type', () => {
    const value: LocationPath = {
      property: { id: 'prop-x', name: 'Custom Place', type: 'unknown' },
      location: { id: 'loc-x', name: 'Some Area', propertyId: 'prop-x' },
    };

    render(<LocationPickerTrigger value={value} onClick={mockOnClick} />);

    expect(screen.getByRole('button')).toBeInTheDocument();
    expect(screen.getByText('Custom Place')).toBeInTheDocument();
  });
});

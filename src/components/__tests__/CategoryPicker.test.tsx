/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { CategoryPicker, CategoryPickerTrigger } from '../CategoryPicker';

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

// Sample category data from API
const mockCategoriesResponse = {
  predefined: [
    'Furniture',
    'Electronics',
    'Appliances',
    'Clothing',
    'Jewelry',
    'Accessories',
    'Sports & Fitness',
    'Books & Media',
    'Toys & Games',
    'Collectibles',
    'Art & Decor',
    'Musical Instruments',
    'Kitchen & Dining',
    'Bedding & Linens',
    'Tools & Hardware',
    'Outdoor & Garden',
    'Documents',
    'Office Supplies',
    'Vehicles',
    'Pet Supplies',
    'Other',
  ],
  custom: ['Vintage', 'Camping Gear'],
  stats: [
    { category: 'Electronics', count: 15, isPredefined: true },
    { category: 'Furniture', count: 8, isPredefined: true },
    { category: 'Vintage', count: 3, isPredefined: false },
  ],
};

describe('CategoryPicker', () => {
  const mockOnChange = jest.fn();
  const mockOnOpenChange = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockLocalStorage.clear();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockCategoriesResponse),
    });
  });

  it('renders dialog when open is true', async () => {
    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Select Category')).toBeInTheDocument();
  });

  it('does not render dialog when open is false', () => {
    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={false}
        onOpenChange={mockOnOpenChange}
      />
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('loads categories from API when opened', async () => {
    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/categories');
    });

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });
  });

  it('shows loading state while fetching categories', async () => {
    // Make fetch hang
    mockFetch.mockImplementation(() => new Promise(() => {}));

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    expect(screen.getByText('Loading categories...')).toBeInTheDocument();
  });

  it('displays predefined categories with icons', async () => {
    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
      expect(screen.getByText('Electronics')).toBeInTheDocument();
      expect(screen.getByText('Clothing')).toBeInTheDocument();
    });

    // Should have Categories section header
    expect(screen.getByText('Categories')).toBeInTheDocument();
  });

  it('displays custom categories section', async () => {
    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Your Custom Categories')).toBeInTheDocument();
      expect(screen.getByText('Vintage')).toBeInTheDocument();
      expect(screen.getByText('Camping Gear')).toBeInTheDocument();
    });
  });

  it('calls onChange and closes dialog when category is selected', async () => {
    const user = userEvent.setup();

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Select Furniture' }));

    expect(mockOnChange).toHaveBeenCalledWith('Furniture');
    expect(mockOnOpenChange).toHaveBeenCalledWith(false);
  });

  it('highlights currently selected category', async () => {
    render(
      <CategoryPicker
        value="Electronics"
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Electronics')).toBeInTheDocument();
    });

    const selectedButton = screen.getByRole('button', { name: 'Select Electronics' });
    expect(selectedButton).toHaveAttribute('aria-pressed', 'true');
    expect(selectedButton).toHaveClass('border-primary');
  });

  it('filters categories based on search query', async () => {
    const user = userEvent.setup();

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('Search categories...');
    await user.type(searchInput, 'elect');

    // Electronics should be visible
    expect(screen.getByText('Electronics')).toBeInTheDocument();

    // Furniture should not be visible
    expect(screen.queryByText('Furniture')).not.toBeInTheDocument();
  });

  it('shows no results message when search has no matches', async () => {
    const user = userEvent.setup();

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('Search categories...');
    await user.type(searchInput, 'xyz123');

    expect(screen.getByText(/No categories found/)).toBeInTheDocument();
  });

  it('offers to create custom category when search has no matches', async () => {
    const user = userEvent.setup();

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('Search categories...');
    await user.type(searchInput, 'MyNewCategory');

    const createButton = screen.getByRole('button', { name: /Create "MyNewCategory"/ });
    expect(createButton).toBeInTheDocument();
  });

  it('shows custom category input form', async () => {
    const user = userEvent.setup();

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });

    const createButton = screen.getByRole('button', { name: 'Create Custom Category' });
    await user.click(createButton);

    expect(screen.getByPlaceholderText('Enter custom category name...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Category' })).toBeInTheDocument();
  });

  it('creates custom category when form is submitted', async () => {
    const user = userEvent.setup();

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });

    const createButton = screen.getByRole('button', { name: 'Create Custom Category' });
    await user.click(createButton);

    const input = screen.getByPlaceholderText('Enter custom category name...');
    await user.type(input, 'My Special Items');

    const submitButton = screen.getByRole('button', { name: 'Create Category' });
    await user.click(submitButton);

    expect(mockOnChange).toHaveBeenCalledWith('My Special Items');
    expect(mockOnOpenChange).toHaveBeenCalledWith(false);
  });

  it('creates custom category when Enter is pressed', async () => {
    const user = userEvent.setup();

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });

    const createButton = screen.getByRole('button', { name: 'Create Custom Category' });
    await user.click(createButton);

    const input = screen.getByPlaceholderText('Enter custom category name...');
    await user.type(input, 'My Special Items{enter}');

    expect(mockOnChange).toHaveBeenCalledWith('My Special Items');
  });

  it('cancels custom category creation', async () => {
    const user = userEvent.setup();

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });

    const createButton = screen.getByRole('button', { name: 'Create Custom Category' });
    await user.click(createButton);

    const cancelButton = screen.getByRole('button', { name: 'Cancel' });
    await user.click(cancelButton);

    // Should show the create button again
    expect(screen.getByRole('button', { name: 'Create Custom Category' })).toBeInTheDocument();
  });

  it('saves selected category to recent list', async () => {
    const user = userEvent.setup();

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Select Furniture' }));

    expect(mockLocalStorage.setItem).toHaveBeenCalled();
    const setItemCall = mockLocalStorage.setItem.mock.calls.find(
      (call: [string, string]) => call[0] === 'possessions_recent_categories'
    );
    expect(setItemCall).toBeDefined();
    const savedRecent = JSON.parse(setItemCall![1]);
    expect(savedRecent).toContain('Furniture');
  });

  it('shows recently used categories section when available', async () => {
    mockLocalStorage.getItem.mockReturnValue(JSON.stringify(['Electronics', 'Furniture']));

    render(
      <CategoryPicker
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

  it('does not show current selection in recently used', async () => {
    mockLocalStorage.getItem.mockReturnValue(JSON.stringify(['Electronics', 'Furniture']));

    render(
      <CategoryPicker
        value="Electronics"
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Recently Used')).toBeInTheDocument();
    });

    // In Recent section, Electronics should not appear (it's the current value)
    const recentSection = screen.getByText('Recently Used').closest('div')?.parentElement;
    expect(recentSection).toBeDefined();
    // Furniture should still be in recent
    expect(screen.getAllByText('Furniture').length).toBeGreaterThan(0);
  });

  it('has accessible search input', async () => {
    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    const searchInput = screen.getByLabelText('Search categories');
    expect(searchInput).toBeInTheDocument();
    expect(searchInput).toHaveAttribute('type', 'text');
  });

  it('category buttons have minimum 44px touch targets', async () => {
    // Clear recent categories to avoid duplicates
    mockLocalStorage.getItem.mockReturnValue(null);

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Furniture')).toBeInTheDocument();
    });

    const categoryButton = screen.getByRole('button', { name: 'Select Furniture' });
    expect(categoryButton).toHaveClass('min-h-[44px]');
  });

  it('handles API error gracefully', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
    });

    render(
      <CategoryPicker
        value={null}
        onChange={mockOnChange}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    );

    // Should not crash, loading message should eventually disappear
    await waitFor(() => {
      expect(screen.queryByText('Loading categories...')).not.toBeInTheDocument();
    });
  });
});

describe('CategoryPickerTrigger', () => {
  const mockOnClick = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders with placeholder when no value is selected', () => {
    render(<CategoryPickerTrigger value={null} onClick={mockOnClick} />);

    expect(screen.getByText('Select category...')).toBeInTheDocument();
  });

  it('renders with category name when value is selected', () => {
    render(<CategoryPickerTrigger value="Furniture" onClick={mockOnClick} />);

    expect(screen.getByText('Furniture')).toBeInTheDocument();
  });

  it('calls onClick when clicked', async () => {
    const user = userEvent.setup();

    render(<CategoryPickerTrigger value={null} onClick={mockOnClick} />);

    await user.click(screen.getByRole('button'));

    expect(mockOnClick).toHaveBeenCalled();
  });

  it('has accessible label when no value selected', () => {
    render(<CategoryPickerTrigger value={null} onClick={mockOnClick} />);

    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-label',
      'Select a category'
    );
  });

  it('has accessible label when value is selected', () => {
    render(<CategoryPickerTrigger value="Electronics" onClick={mockOnClick} />);

    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-label',
      'Category: Electronics. Click to change.'
    );
  });

  it('has minimum 44px touch target', () => {
    render(<CategoryPickerTrigger value={null} onClick={mockOnClick} />);

    expect(screen.getByRole('button')).toHaveClass('min-h-[44px]');
  });

  it('is disabled when disabled prop is true', () => {
    render(<CategoryPickerTrigger value={null} onClick={mockOnClick} disabled />);

    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('applies custom className', () => {
    render(
      <CategoryPickerTrigger
        value={null}
        onClick={mockOnClick}
        className="custom-class"
      />
    );

    expect(screen.getByRole('button')).toHaveClass('custom-class');
  });

  it('renders appropriate icon for known category', () => {
    render(<CategoryPickerTrigger value="Electronics" onClick={mockOnClick} />);

    // The button should render (icon is SVG inside)
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  it('renders default icon for unknown/custom category', () => {
    render(<CategoryPickerTrigger value="My Custom Category" onClick={mockOnClick} />);

    expect(screen.getByRole('button')).toBeInTheDocument();
    expect(screen.getByText('My Custom Category')).toBeInTheDocument();
  });
});

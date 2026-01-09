/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ItemCard, ItemCardSkeleton, ItemCardData } from '../ItemCard';

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: function MockImage({
    src,
    alt,
    className,
  }: {
    src: string;
    alt: string;
    className?: string;
    fill?: boolean;
    sizes?: string;
    loading?: string;
  }) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={className} data-testid="item-image" />;
  },
}));

// Mock next/link
jest.mock('next/link', () => ({
  __esModule: true,
  default: function MockLink({
    children,
    href,
    className,
    'aria-label': ariaLabel,
  }: {
    children: React.ReactNode;
    href: string;
    className?: string;
    'aria-label'?: string;
  }) {
    return (
      <a href={href} className={className} aria-label={ariaLabel}>
        {children}
      </a>
    );
  },
}));

const mockItem: ItemCardData = {
  id: 'item-1',
  name: 'Test Item',
  category: 'Electronics',
  images: ['https://example.com/image.jpg'],
  state: 'ACTIVE',
  value: '1500',
  currentProperty: { id: 'prop-1', name: 'Home' },
  currentLocation: { id: 'loc-1', name: 'Office' },
  currentContainer: { id: 'cont-1', name: 'Box 1' },
};

const mockItemNoImage: ItemCardData = {
  id: 'item-2',
  name: 'No Image Item',
  category: 'Books',
  images: null,
  state: 'STORED',
  value: '50',
  currentProperty: { id: 'prop-1', name: 'Home' },
  currentLocation: null,
  currentContainer: null,
};

const mockItemMinimal: ItemCardData = {
  id: 'item-3',
  name: 'Minimal Item',
  category: null,
  images: [],
  state: null,
  value: null,
  currentProperty: null,
  currentLocation: null,
  currentContainer: null,
};

describe('ItemCard', () => {
  describe('Basic rendering', () => {
    it('renders without errors', () => {
      render(<ItemCard item={mockItem} />);
      expect(screen.getByText('Test Item')).toBeInTheDocument();
    });

    it('displays item name', () => {
      render(<ItemCard item={mockItem} />);
      expect(screen.getByText('Test Item')).toBeInTheDocument();
    });

    it('displays photo thumbnail at 80x80px minimum in default variant', () => {
      render(<ItemCard item={mockItem} />);
      const image = screen.getByTestId('item-image');
      expect(image).toHaveAttribute('src', 'https://example.com/image.jpg');
      // Parent container should have w-20 h-20 (80px)
      expect(image.parentElement).toHaveClass('h-20', 'w-20');
    });

    it('shows item location path', () => {
      render(<ItemCard item={mockItem} />);
      expect(screen.getByText('Home → Office → Box 1')).toBeInTheDocument();
    });

    it('shows item category', () => {
      render(<ItemCard item={mockItem} />);
      expect(screen.getByText('Electronics')).toBeInTheDocument();
    });

    it('shows item state badge', () => {
      render(<ItemCard item={mockItem} />);
      expect(screen.getByText('active')).toBeInTheDocument();
    });

    it('shows item value', () => {
      render(<ItemCard item={mockItem} />);
      expect(screen.getByText('$1,500')).toBeInTheDocument();
    });

    it('links to item detail by default', () => {
      render(<ItemCard item={mockItem} />);
      const link = screen.getByRole('link');
      expect(link).toHaveAttribute('href', '/items/item-1');
    });

    it('has accessible aria-label for link', () => {
      render(<ItemCard item={mockItem} />);
      const link = screen.getByRole('link');
      expect(link).toHaveAttribute('aria-label', 'View details for Test Item');
    });
  });

  describe('Missing photo handling', () => {
    it('shows placeholder icon when no images', () => {
      render(<ItemCard item={mockItemNoImage} />);
      // No <img> element should exist
      expect(screen.queryByTestId('item-image')).not.toBeInTheDocument();
    });

    it('shows placeholder icon when images array is empty', () => {
      render(<ItemCard item={mockItemMinimal} />);
      expect(screen.queryByTestId('item-image')).not.toBeInTheDocument();
    });

    it('renders correctly with null images', () => {
      render(<ItemCard item={mockItemNoImage} />);
      expect(screen.getByText('No Image Item')).toBeInTheDocument();
    });
  });

  describe('Compact variant', () => {
    it('omits category in compact variant', () => {
      render(<ItemCard item={mockItem} variant="compact" />);
      expect(screen.queryByText('Electronics')).not.toBeInTheDocument();
    });

    it('omits value in compact variant', () => {
      render(<ItemCard item={mockItem} variant="compact" />);
      expect(screen.queryByText('$1,500')).not.toBeInTheDocument();
    });

    it('shows smaller thumbnail in compact variant', () => {
      render(<ItemCard item={mockItem} variant="compact" />);
      const image = screen.getByTestId('item-image');
      // Parent container should have w-12 h-12 (48px) in compact mode
      expect(image.parentElement).toHaveClass('h-12', 'w-12');
    });

    it('still shows item name in compact variant', () => {
      render(<ItemCard item={mockItem} variant="compact" />);
      expect(screen.getByText('Test Item')).toBeInTheDocument();
    });

    it('still shows location in compact variant', () => {
      render(<ItemCard item={mockItem} variant="compact" />);
      expect(screen.getByText('Home → Office → Box 1')).toBeInTheDocument();
    });

    it('still shows state badge in compact variant', () => {
      render(<ItemCard item={mockItem} variant="compact" />);
      expect(screen.getByText('active')).toBeInTheDocument();
    });
  });

  describe('Multi-select mode', () => {
    it('shows checkbox when selectable is true', () => {
      render(<ItemCard item={mockItem} selectable />);
      expect(screen.getByRole('checkbox')).toBeInTheDocument();
    });

    it('checkbox is unchecked when selected is false', () => {
      render(<ItemCard item={mockItem} selectable selected={false} />);
      const checkbox = screen.getByRole('checkbox');
      expect(checkbox).not.toBeChecked();
    });

    it('checkbox is checked when selected is true', () => {
      render(<ItemCard item={mockItem} selectable selected />);
      const checkbox = screen.getByRole('checkbox');
      expect(checkbox).toBeChecked();
    });

    it('calls onSelectionChange when checkbox is clicked', () => {
      const handleChange = jest.fn();
      render(
        <ItemCard item={mockItem} selectable selected={false} onSelectionChange={handleChange} />
      );
      const checkbox = screen.getByRole('checkbox');
      fireEvent.click(checkbox);
      expect(handleChange).toHaveBeenCalledWith('item-1', true);
    });

    it('calls onSelectionChange with false when unchecking', () => {
      const handleChange = jest.fn();
      render(<ItemCard item={mockItem} selectable selected onSelectionChange={handleChange} />);
      const checkbox = screen.getByRole('checkbox');
      fireEvent.click(checkbox);
      expect(handleChange).toHaveBeenCalledWith('item-1', false);
    });

    it('has accessible label on checkbox', () => {
      render(<ItemCard item={mockItem} selectable />);
      expect(screen.getByLabelText('Select Test Item')).toBeInTheDocument();
    });

    it('checkbox has minimum 44px touch target', () => {
      render(<ItemCard item={mockItem} selectable />);
      const checkboxLabel = screen.getByLabelText('Select Test Item');
      expect(checkboxLabel).toHaveClass('min-w-[44px]', 'min-h-[44px]');
    });

    it('applies selected styling when selected', () => {
      const { container } = render(<ItemCard item={mockItem} selectable selected />);
      const card = container.firstChild?.firstChild;
      expect(card).toHaveClass('ring-2');
    });

    it('does not show checkbox when selectable is false', () => {
      render(<ItemCard item={mockItem} selectable={false} />);
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });
  });

  describe('Click handling', () => {
    it('calls onClick when card is clicked and linkToDetail is false', () => {
      const handleClick = jest.fn();
      render(<ItemCard item={mockItem} linkToDetail={false} onClick={handleClick} />);
      const card = screen.getByRole('button');
      fireEvent.click(card);
      expect(handleClick).toHaveBeenCalledWith(mockItem);
    });

    it('does not have button role when linkToDetail is true', () => {
      render(<ItemCard item={mockItem} linkToDetail />);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('does not render link when linkToDetail is false', () => {
      render(<ItemCard item={mockItem} linkToDetail={false} />);
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('supports keyboard activation with Enter when linkToDetail is false', () => {
      const handleClick = jest.fn();
      render(<ItemCard item={mockItem} linkToDetail={false} onClick={handleClick} />);
      const card = screen.getByRole('button');
      fireEvent.keyDown(card, { key: 'Enter' });
      expect(handleClick).toHaveBeenCalledWith(mockItem);
    });

    it('supports keyboard activation with Space when linkToDetail is false', () => {
      const handleClick = jest.fn();
      render(<ItemCard item={mockItem} linkToDetail={false} onClick={handleClick} />);
      const card = screen.getByRole('button');
      fireEvent.keyDown(card, { key: ' ' });
      expect(handleClick).toHaveBeenCalledWith(mockItem);
    });
  });

  describe('State badge variants', () => {
    const states = [
      { state: 'ACTIVE', display: 'active' },
      { state: 'STORED', display: 'stored' },
      { state: 'PACKED', display: 'packed' },
      { state: 'IN_TRANSIT', display: 'in transit' },
      { state: 'LOANED', display: 'loaned' },
      { state: 'LISTED', display: 'listed' },
      { state: 'UNKNOWN', display: 'unknown' },
      { state: 'SOLD', display: 'sold' },
      { state: 'DONATED', display: 'donated' },
      { state: 'DISPOSED', display: 'disposed' },
    ];

    test.each(states)('renders $state state correctly as "$display"', ({ state, display }) => {
      const item = { ...mockItemMinimal, state };
      render(<ItemCard item={item} />);
      expect(screen.getByText(display)).toBeInTheDocument();
    });
  });

  describe('Location string building', () => {
    it('shows only property when location and container are null', () => {
      const item: ItemCardData = {
        ...mockItemMinimal,
        currentProperty: { id: 'p1', name: 'Home' },
      };
      render(<ItemCard item={item} />);
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    it('shows property and location when container is null', () => {
      const item: ItemCardData = {
        ...mockItemMinimal,
        currentProperty: { id: 'p1', name: 'Home' },
        currentLocation: { id: 'l1', name: 'Office' },
      };
      render(<ItemCard item={item} />);
      expect(screen.getByText('Home → Office')).toBeInTheDocument();
    });

    it('shows only container when property and location are null', () => {
      const item: ItemCardData = {
        ...mockItemMinimal,
        currentContainer: { id: 'c1', name: 'Box 1' },
      };
      render(<ItemCard item={item} />);
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    it('shows no location row when all location fields are null', () => {
      render(<ItemCard item={mockItemMinimal} />);
      expect(screen.queryByText('→')).not.toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has ARIA labels on interactive elements', () => {
      render(<ItemCard item={mockItem} />);
      expect(screen.getByRole('link')).toHaveAttribute('aria-label');
    });

    it('checkbox has aria-describedby pointing to item name', () => {
      render(<ItemCard item={mockItem} selectable />);
      const checkbox = screen.getByRole('checkbox');
      expect(checkbox).toHaveAttribute('aria-describedby', 'item-item-1-name');
    });

    it('has aria-selected when in selectable mode', () => {
      const { container } = render(<ItemCard item={mockItem} selectable selected />);
      const card = container.querySelector('[aria-selected]');
      expect(card).toHaveAttribute('aria-selected', 'true');
    });

    it('image container is aria-hidden', () => {
      const { container } = render(<ItemCard item={mockItem} />);
      const imageContainer = container.querySelector('[aria-hidden="true"]');
      expect(imageContainer).toBeInTheDocument();
    });
  });

  describe('Responsive and performance', () => {
    it('applies hover styles', () => {
      const { container } = render(<ItemCard item={mockItem} />);
      const cardContent = container.querySelector('.hover\\:bg-accent\\/50');
      expect(cardContent).toBeInTheDocument();
    });

    it('uses consistent min-height for list rendering', () => {
      const { container } = render(<ItemCard item={mockItem} />);
      const cardContent = container.querySelector('.min-h-\\[68px\\]');
      expect(cardContent).toBeInTheDocument();
    });

    it('accepts custom className', () => {
      const { container } = render(<ItemCard item={mockItem} className="custom-class" />);
      const cardContent = container.querySelector('.custom-class');
      expect(cardContent).toBeInTheDocument();
    });
  });
});

describe('ItemCardSkeleton', () => {
  it('renders without errors', () => {
    const { container } = render(<ItemCardSkeleton />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('has aria-hidden for accessibility', () => {
    const { container } = render(<ItemCardSkeleton />);
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows default variant skeleton with correct structure', () => {
    const { container } = render(<ItemCardSkeleton />);
    // Image placeholder with h-20 w-20 for default variant
    const imagePlaceholder = container.querySelector('.h-20.w-20');
    expect(imagePlaceholder).toBeInTheDocument();
    // Has content placeholders
    const contentPlaceholders = container.querySelectorAll('.bg-muted');
    expect(contentPlaceholders.length).toBeGreaterThanOrEqual(3);
  });

  it('shows compact variant skeleton with 2 content rows', () => {
    const { container } = render(<ItemCardSkeleton variant="compact" />);
    const image = container.querySelector('.h-12.w-12');
    expect(image).toBeInTheDocument();
  });

  it('shows checkbox placeholder when selectable', () => {
    const { container } = render(<ItemCardSkeleton selectable />);
    const checkboxPlaceholder = container.querySelector('.h-5.w-5.rounded.border-2');
    expect(checkboxPlaceholder).toBeInTheDocument();
  });

  it('does not show checkbox placeholder when not selectable', () => {
    const { container } = render(<ItemCardSkeleton selectable={false} />);
    const checkboxPlaceholder = container.querySelector('.border-2.border-muted');
    expect(checkboxPlaceholder).not.toBeInTheDocument();
  });

  it('accepts custom className', () => {
    const { container } = render(<ItemCardSkeleton className="custom-skeleton" />);
    expect(container.firstChild).toHaveClass('custom-skeleton');
  });

  it('has animate-pulse class for loading animation', () => {
    const { container } = render(<ItemCardSkeleton />);
    expect(container.firstChild).toHaveClass('animate-pulse');
  });
});

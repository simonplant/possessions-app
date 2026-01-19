/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ContainerCard, ContainerCardSkeleton, ContainerCardData } from '../ContainerCard';

// Mock next/link
jest.mock('next/link', () => ({
  __esModule: true,
  default: function MockLink({
    children,
    href,
    className,
    'aria-label': ariaLabel,
    'aria-describedby': ariaDescribedby,
  }: {
    children: React.ReactNode;
    href: string;
    className?: string;
    'aria-label'?: string;
    'aria-describedby'?: string;
  }) {
    return (
      <a
        href={href}
        className={className}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedby}
      >
        {children}
      </a>
    );
  },
}));

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: function MockImage({
    src,
    alt,
    className,
    fill,
    sizes,
  }: {
    src: string;
    alt: string;
    className?: string;
    fill?: boolean;
    sizes?: string;
  }) {
    return (
      <img
        src={src}
        alt={alt}
        className={className}
        data-fill={fill?.toString()}
        data-sizes={sizes}
      />
    );
  },
}));

const mockContainer: ContainerCardData = {
  id: 'cont-1',
  name: 'Kitchen Box 1',
  type: 'box',
  description: 'Kitchen items for moving',
  label: 'possessions://container/cont-1',
  isSealed: false,
  isPacked: false,
  currentBuilding: { id: 'prop-1', name: 'Home' },
  currentLocation: { id: 'loc-1', name: 'Kitchen' },
  items: [
    { id: 'item-1', name: 'Blender', category: 'Appliances' },
    { id: 'item-2', name: 'Toaster', category: 'Appliances' },
    { id: 'item-3', name: 'Coffee Maker', category: 'Appliances' },
  ],
  itemCount: 3,
};

const mockSealedContainer: ContainerCardData = {
  id: 'cont-2',
  name: 'Winter Clothes',
  type: 'bin',
  isSealed: true,
  isPacked: true,
  currentBuilding: { id: 'prop-1', name: 'Home' },
  currentLocation: { id: 'loc-2', name: 'Garage' },
  items: [],
  itemCount: 0,
};

const mockPackedContainer: ContainerCardData = {
  id: 'cont-3',
  name: 'Books',
  type: 'box',
  isSealed: false,
  isPacked: true,
  currentBuilding: { id: 'prop-1', name: 'Home' },
  items: [],
  itemCount: 5,
};

const mockContainerManyItems: ContainerCardData = {
  id: 'cont-4',
  name: 'Storage Box',
  isSealed: false,
  isPacked: false,
  items: [
    { id: 'item-1', name: 'Item 1' },
    { id: 'item-2', name: 'Item 2' },
    { id: 'item-3', name: 'Item 3' },
    { id: 'item-4', name: 'Item 4' },
    { id: 'item-5', name: 'Item 5' },
    { id: 'item-6', name: 'Item 6' },
    { id: 'item-7', name: 'Item 7' },
  ],
  itemCount: 7,
};

const mockMinimalContainer: ContainerCardData = {
  id: 'cont-5',
  name: 'Simple Box',
  isSealed: false,
  isPacked: false,
};

const mockContainerWithPhoto: ContainerCardData = {
  id: 'cont-6',
  name: 'Photographed Box',
  isSealed: true,
  isPacked: true,
  externalPhotoUrl: '/uploads/container-photo-123.jpg',
  currentBuilding: { id: 'prop-1', name: 'Home' },
  items: [],
  itemCount: 3,
};

describe('ContainerCard', () => {
  describe('Basic rendering', () => {
    it('renders without errors', () => {
      render(<ContainerCard container={mockContainer} />);
      expect(screen.getByText('Kitchen Box 1')).toBeInTheDocument();
    });

    it('displays container name', () => {
      render(<ContainerCard container={mockContainer} />);
      expect(screen.getByText('Kitchen Box 1')).toBeInTheDocument();
    });

    it('displays container type', () => {
      render(<ContainerCard container={mockContainer} />);
      expect(screen.getByText('box')).toBeInTheDocument();
    });

    it('shows location path', () => {
      render(<ContainerCard container={mockContainer} />);
      expect(screen.getByText('Home → Kitchen')).toBeInTheDocument();
    });

    it('shows item count', () => {
      render(<ContainerCard container={mockContainer} />);
      expect(screen.getByText('3 items')).toBeInTheDocument();
    });

    it('shows singular item count correctly', () => {
      const singleItemContainer = { ...mockMinimalContainer, itemCount: 1 };
      render(<ContainerCard container={singleItemContainer} />);
      expect(screen.getByText('1 item')).toBeInTheDocument();
    });

    it('links to container detail by default', () => {
      render(<ContainerCard container={mockContainer} />);
      const link = screen.getByRole('link');
      expect(link).toHaveAttribute('href', '/containers/cont-1');
    });

    it('has accessible aria-label for link', () => {
      render(<ContainerCard container={mockContainer} />);
      const link = screen.getByRole('link');
      expect(link).toHaveAttribute('aria-label', 'View details for Kitchen Box 1');
    });
  });

  describe('QR code preview', () => {
    it('shows QR code icon when container has label', () => {
      render(<ContainerCard container={mockContainer} />);
      const qrIcon = screen.getByLabelText('QR code available');
      expect(qrIcon).toBeInTheDocument();
    });

    it('does not show QR code icon when container has no label', () => {
      render(<ContainerCard container={mockMinimalContainer} />);
      expect(screen.queryByLabelText('QR code available')).not.toBeInTheDocument();
    });
  });

  describe('External photo thumbnail', () => {
    it('shows external photo thumbnail when externalPhotoUrl is present', () => {
      render(<ContainerCard container={mockContainerWithPhoto} />);
      const photo = screen.getByAltText('Photographed Box exterior');
      expect(photo).toBeInTheDocument();
      expect(photo).toHaveAttribute('src', '/uploads/container-photo-123.jpg');
    });

    it('shows Package icon when no external photo URL', () => {
      const { container } = render(<ContainerCard container={mockMinimalContainer} />);
      // Package icon should be visible (inside bg-primary/10 container)
      const iconContainer = container.querySelector('.bg-primary\\/10');
      expect(iconContainer).toBeInTheDocument();
    });

    it('does not show Package icon when external photo is present', () => {
      const { container } = render(<ContainerCard container={mockContainerWithPhoto} />);
      // bg-primary/10 is only used for the icon placeholder, not the photo
      const iconContainer = container.querySelector('.bg-primary\\/10');
      expect(iconContainer).not.toBeInTheDocument();
    });

    it('renders photo with correct alt text for accessibility', () => {
      render(<ContainerCard container={mockContainerWithPhoto} />);
      const photo = screen.getByRole('img', { name: 'Photographed Box exterior' });
      expect(photo).toBeInTheDocument();
    });

    it('renders photo thumbnail in list variant', () => {
      render(<ContainerCard container={mockContainerWithPhoto} variant="list" />);
      const photo = screen.getByAltText('Photographed Box exterior');
      expect(photo).toBeInTheDocument();
      expect(photo).toHaveAttribute('data-sizes', '48px');
    });

    it('renders photo thumbnail in default variant', () => {
      render(<ContainerCard container={mockContainerWithPhoto} />);
      const photo = screen.getByAltText('Photographed Box exterior');
      expect(photo).toHaveAttribute('data-sizes', '40px');
    });
  });

  describe('Packed/unpacked state indicators', () => {
    it('shows Sealed badge when container is sealed', () => {
      render(<ContainerCard container={mockSealedContainer} />);
      expect(screen.getByText('Sealed')).toBeInTheDocument();
    });

    it('shows Packed badge when container is packed but not sealed', () => {
      render(<ContainerCard container={mockPackedContainer} />);
      expect(screen.getByText('Packed')).toBeInTheDocument();
    });

    it('shows Open badge when container is neither packed nor sealed', () => {
      render(<ContainerCard container={mockMinimalContainer} />);
      expect(screen.getByText('Open')).toBeInTheDocument();
    });

    it('shows Sealed badge with proper styling', () => {
      render(<ContainerCard container={mockSealedContainer} />);
      const badge = screen.getByText('Sealed').closest('span');
      // Using amber colors for WCAG AA contrast compliance
      expect(badge).toHaveClass('bg-amber-50', 'text-amber-800');
    });
  });

  describe('Expandable contents preview', () => {
    it('shows expand button when container has items', () => {
      render(<ContainerCard container={mockContainer} />);
      expect(screen.getByRole('button', { name: /show contents preview/i })).toBeInTheDocument();
    });

    it('does not show expand button when container has no items', () => {
      render(<ContainerCard container={mockSealedContainer} />);
      expect(
        screen.queryByRole('button', { name: /show contents preview/i })
      ).not.toBeInTheDocument();
    });

    it('expands to show contents on click', () => {
      render(<ContainerCard container={mockContainer} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      fireEvent.click(expandButton);
      expect(screen.getByText('Blender')).toBeInTheDocument();
      expect(screen.getByText('Toaster')).toBeInTheDocument();
    });

    it('collapses contents on second click', () => {
      render(<ContainerCard container={mockContainer} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      fireEvent.click(expandButton);
      expect(screen.getByText('Blender')).toBeInTheDocument();

      const hideButton = screen.getByRole('button', { name: /hide contents preview/i });
      fireEvent.click(hideButton);
      expect(screen.queryByText('Blender')).not.toBeInTheDocument();
    });

    it('shows only first 5 items in preview', () => {
      render(<ContainerCard container={mockContainerManyItems} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      fireEvent.click(expandButton);

      expect(screen.getByText('Item 1')).toBeInTheDocument();
      expect(screen.getByText('Item 5')).toBeInTheDocument();
      expect(screen.queryByText('Item 6')).not.toBeInTheDocument();
    });

    it('shows "+X more items" when there are more than 5 items', () => {
      render(<ContainerCard container={mockContainerManyItems} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      fireEvent.click(expandButton);

      expect(screen.getByText('+2 more items')).toBeInTheDocument();
    });

    it('expand button has minimum 44px touch target', () => {
      render(<ContainerCard container={mockContainer} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      expect(expandButton).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    });

    it('has aria-expanded attribute on expand button', () => {
      render(<ContainerCard container={mockContainer} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      expect(expandButton).toHaveAttribute('aria-expanded', 'false');

      fireEvent.click(expandButton);
      expect(screen.getByRole('button', { name: /hide contents preview/i })).toHaveAttribute(
        'aria-expanded',
        'true'
      );
    });

    it('has aria-controls pointing to contents region', () => {
      render(<ContainerCard container={mockContainer} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      expect(expandButton).toHaveAttribute('aria-controls', 'container-cont-1-contents');
    });

    it('supports keyboard activation with Enter', () => {
      render(<ContainerCard container={mockContainer} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      fireEvent.keyDown(expandButton, { key: 'Enter' });
      expect(screen.getByText('Blender')).toBeInTheDocument();
    });

    it('supports keyboard activation with Space', () => {
      render(<ContainerCard container={mockContainer} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      fireEvent.keyDown(expandButton, { key: ' ' });
      expect(screen.getByText('Blender')).toBeInTheDocument();
    });

    it('shows item categories in preview', () => {
      render(<ContainerCard container={mockContainer} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      fireEvent.click(expandButton);
      expect(screen.getAllByText('Appliances').length).toBe(3);
    });

    it('contents region has aria-live for screen readers', () => {
      render(<ContainerCard container={mockContainer} />);
      const expandButton = screen.getByRole('button', { name: /show contents preview/i });
      fireEvent.click(expandButton);

      const contentsRegion = screen.getByRole('region', { name: /contents of kitchen box 1/i });
      expect(contentsRegion).toHaveAttribute('aria-live', 'polite');
    });
  });

  describe('List variant', () => {
    it('renders in list variant', () => {
      const { container } = render(<ContainerCard container={mockContainer} variant="list" />);
      const card = container.querySelector('.flex.items-center');
      expect(card).toBeInTheDocument();
    });

    it('shows larger icon in list variant', () => {
      const { container } = render(<ContainerCard container={mockContainer} variant="list" />);
      // List variant has h-12 w-12 icon container
      const iconContainer = container.querySelector('.h-12.w-12');
      expect(iconContainer).toBeInTheDocument();
    });
  });

  describe('Click handling', () => {
    // Use container without items to avoid having multiple buttons
    const containerNoItems: ContainerCardData = {
      id: 'cont-click',
      name: 'Clickable Box',
      isSealed: false,
      isPacked: false,
      items: [],
      itemCount: 0,
    };

    it('calls onClick when card is clicked and linkToDetail is false', () => {
      const handleClick = jest.fn();
      render(
        <ContainerCard container={containerNoItems} linkToDetail={false} onClick={handleClick} />
      );
      const card = screen.getByRole('button');
      fireEvent.click(card);
      expect(handleClick).toHaveBeenCalledWith(containerNoItems);
    });

    it('does not have button role when linkToDetail is true', () => {
      render(<ContainerCard container={mockContainer} linkToDetail />);
      // The expand button should exist but not the card as a button
      const buttons = screen.getAllByRole('button');
      // Only the expand button should exist when linkToDetail is true
      expect(buttons).toHaveLength(1);
      expect(buttons[0]).toHaveAttribute('aria-label', 'Show contents preview');
    });

    it('does not render link when linkToDetail is false', () => {
      render(<ContainerCard container={containerNoItems} linkToDetail={false} />);
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('supports keyboard activation with Enter when linkToDetail is false', () => {
      const handleClick = jest.fn();
      render(
        <ContainerCard container={containerNoItems} linkToDetail={false} onClick={handleClick} />
      );
      const card = screen.getByRole('button');
      fireEvent.keyDown(card, { key: 'Enter' });
      expect(handleClick).toHaveBeenCalledWith(containerNoItems);
    });

    it('supports keyboard activation with Space when linkToDetail is false', () => {
      const handleClick = jest.fn();
      render(
        <ContainerCard container={containerNoItems} linkToDetail={false} onClick={handleClick} />
      );
      const card = screen.getByRole('button');
      fireEvent.keyDown(card, { key: ' ' });
      expect(handleClick).toHaveBeenCalledWith(containerNoItems);
    });
  });

  describe('Location string building', () => {
    it('shows only property when location is null', () => {
      const container: ContainerCardData = {
        ...mockMinimalContainer,
        currentBuilding: { id: 'p1', name: 'Home' },
      };
      render(<ContainerCard container={container} />);
      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    it('shows property and location when both present', () => {
      render(<ContainerCard container={mockContainer} />);
      expect(screen.getByText('Home → Kitchen')).toBeInTheDocument();
    });

    it('shows no location row when all location fields are null', () => {
      render(<ContainerCard container={mockMinimalContainer} />);
      expect(screen.queryByText('→')).not.toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has ARIA labels on interactive elements', () => {
      render(<ContainerCard container={mockContainer} />);
      expect(screen.getByRole('link')).toHaveAttribute('aria-label');
    });

    it('has aria-describedby pointing to container name', () => {
      render(<ContainerCard container={mockContainer} />);
      const link = screen.getByRole('link');
      expect(link).toHaveAttribute('aria-describedby', 'container-cont-1-name');
    });

    it('icon containers are aria-hidden', () => {
      const { container } = render(<ContainerCard container={mockContainer} />);
      const iconContainers = container.querySelectorAll('[aria-hidden="true"]');
      expect(iconContainers.length).toBeGreaterThan(0);
    });
  });

  describe('Responsive and performance', () => {
    it('applies hover styles', () => {
      const { container } = render(<ContainerCard container={mockContainer} />);
      const cardContent = container.querySelector('.hover\\:bg-accent\\/50');
      expect(cardContent).toBeInTheDocument();
    });

    it('uses consistent min-height for touch targets', () => {
      const { container } = render(<ContainerCard container={mockContainer} />);
      const cardContent = container.querySelector('.min-h-\\[88px\\]');
      expect(cardContent).toBeInTheDocument();
    });

    it('accepts custom className', () => {
      const { container } = render(
        <ContainerCard container={mockContainer} className="custom-class" />
      );
      const cardContent = container.querySelector('.custom-class');
      expect(cardContent).toBeInTheDocument();
    });

    it('uses itemCount when items array is not provided', () => {
      const containerWithCount: ContainerCardData = {
        ...mockMinimalContainer,
        itemCount: 10,
      };
      render(<ContainerCard container={containerWithCount} />);
      expect(screen.getByText('10 items')).toBeInTheDocument();
    });
  });
});

describe('ContainerCardSkeleton', () => {
  it('renders without errors', () => {
    const { container } = render(<ContainerCardSkeleton />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('has aria-hidden for accessibility', () => {
    const { container } = render(<ContainerCardSkeleton />);
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows default variant skeleton with correct structure', () => {
    const { container } = render(<ContainerCardSkeleton />);
    // Icon placeholder with h-10 w-10 for default variant
    const iconPlaceholder = container.querySelector('.h-10.w-10');
    expect(iconPlaceholder).toBeInTheDocument();
  });

  it('shows list variant skeleton with larger icon', () => {
    const { container } = render(<ContainerCardSkeleton variant="list" />);
    const iconPlaceholder = container.querySelector('.h-12.w-12');
    expect(iconPlaceholder).toBeInTheDocument();
  });

  it('accepts custom className', () => {
    const { container } = render(<ContainerCardSkeleton className="custom-skeleton" />);
    expect(container.firstChild).toHaveClass('custom-skeleton');
  });

  it('has animate-pulse class for loading animation', () => {
    const { container } = render(<ContainerCardSkeleton />);
    expect(container.firstChild).toHaveClass('animate-pulse');
  });

  it('shows QR placeholder in corner', () => {
    const { container } = render(<ContainerCardSkeleton />);
    // QR placeholder positioned at right-3 top-3
    const qrPlaceholder = container.querySelector('.right-3.top-3');
    expect(qrPlaceholder).toBeInTheDocument();
  });
});

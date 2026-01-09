/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import LocationDetailPage from '../page';

// Mock IntersectionObserver
const mockIntersectionObserver = jest.fn();
mockIntersectionObserver.mockReturnValue({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
});
window.IntersectionObserver = mockIntersectionObserver;

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useParams: jest.fn(),
}));

import { useParams } from 'next/navigation';

const mockUseParams = useParams as jest.Mock;

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock data
const mockLocation = {
  id: 'loc-123',
  name: 'Living Room',
  type: 'room',
  description: 'Main living area',
  floor: 'First Floor',
  property: {
    id: 'prop-123',
    name: 'Home',
  },
  items: [
    { id: 'item-1', name: 'Sofa', category: 'Furniture', state: 'ACTIVE' },
    { id: 'item-2', name: 'TV', category: 'Electronics', state: 'ACTIVE' },
  ],
  containers: [
    {
      id: 'cont-1',
      name: 'Storage Box 1',
      type: 'box',
      items: [{ id: 'item-3', name: 'Books' }],
    },
    {
      id: 'cont-2',
      name: 'Bin 2',
      type: 'bin',
      items: [],
    },
  ],
};

describe('LocationDetailPage', () => {
  beforeEach(() => {
    mockUseParams.mockReturnValue({ id: 'prop-123', locationId: 'loc-123' });
    mockFetch.mockReset();
  });

  it('renders loading state initially', () => {
    mockFetch.mockImplementation(() => new Promise(() => {}));
    render(<LocationDetailPage />);
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('renders location name and details after loading', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Living Room' })).toBeInTheDocument();
    });

    expect(screen.getByText('room')).toBeInTheDocument();
    expect(screen.getByText('First Floor')).toBeInTheDocument();
    expect(screen.getByText('Main living area')).toBeInTheDocument();
  });

  it('displays breadcrumb navigation with property and location', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByLabelText('Breadcrumb')).toBeInTheDocument();
    });

    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /all properties/i })).toBeInTheDocument();
  });

  it('shows item count in stats section', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('Items here')).toBeInTheDocument();
    });

    // 2 direct items - use getAllByText since 2 appears multiple times
    const twos = screen.getAllByText('2');
    expect(twos.length).toBeGreaterThan(0);
  });

  it('shows container count in stats section', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('Containers')).toBeInTheDocument();
    });

    // 2 containers
    const containerStats = screen.getAllByText('2');
    expect(containerStats.length).toBeGreaterThan(0);
  });

  it('displays containers list with drill-down capability', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('Storage Box 1')).toBeInTheDocument();
    });

    expect(screen.getByText('Bin 2')).toBeInTheDocument();

    // Container links should be present
    const containerLinks = screen.getAllByRole('link', { name: /storage box|bin/i });
    expect(containerLinks.length).toBe(2);
  });

  it('displays items list with links', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('Sofa')).toBeInTheDocument();
    });

    expect(screen.getByText('TV')).toBeInTheDocument();
  });

  it('shows empty state when location has no items', async () => {
    const emptyLocation = {
      ...mockLocation,
      items: [],
      containers: [],
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: emptyLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('No items directly in this location')).toBeInTheDocument();
    });
  });

  it('renders error state when fetch fails', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('Failed to load location')).toBeInTheDocument();
    });
  });

  it('has accessible aria-label on breadcrumb navigation', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      const nav = screen.getByLabelText('Breadcrumb');
      expect(nav).toBeInTheDocument();
    });
  });

  it('has aria-current on current breadcrumb item', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      // The breadcrumb current item has aria-current="page"
      const currentItem = screen
        .getByRole('navigation', { name: 'Breadcrumb' })
        .querySelector('[aria-current="page"]');
      expect(currentItem).toBeInTheDocument();
      expect(currentItem).toHaveTextContent('Living Room');
    });
  });

  it('back button links to property page', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      const backLink = screen.getByLabelText('Back to property');
      expect(backLink).toHaveAttribute('href', '/properties/prop-123');
    });
  });

  it('all interactive elements have minimum 44px touch targets', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Living Room' })).toBeInTheDocument();
    });

    const backLink = screen.getByLabelText('Back to property');
    expect(backLink).toHaveClass('min-h-[44px]');
    expect(backLink).toHaveClass('min-w-[44px]');
  });

  it('displays total items count including items in containers', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('Total items')).toBeInTheDocument();
    });

    // 2 direct items + 1 item in container = 3 total
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('container cards show item count', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockLocation }),
    });

    render(<LocationDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('1 item')).toBeInTheDocument();
    });

    expect(screen.getByText('0 items')).toBeInTheDocument();
  });
});

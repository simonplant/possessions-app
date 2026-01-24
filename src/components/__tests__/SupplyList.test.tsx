/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SupplyList } from '../SupplyList';

// Mock next/link
jest.mock('next/link', () => {
  return function MockLink({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) {
    return <a href={href}>{children}</a>;
  };
});

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

const mockSupplyData = {
  projectId: 'project-1',
  projectName: 'House Move',
  totalItems: 50,
  supplies: [
    {
      name: 'Small Boxes (16x12x12)',
      quantity: 3,
      category: 'boxes',
      notes: 'For books, heavy items, fragile items',
    },
    {
      name: 'Medium Boxes (18x18x16)',
      quantity: 4,
      category: 'boxes',
      notes: 'For kitchen items, clothes, general items',
    },
    {
      name: 'Large Boxes (24x18x18)',
      quantity: 3,
      category: 'boxes',
      notes: 'For pillows, linens, light bulky items',
    },
    {
      name: 'Packing Paper (lbs)',
      quantity: 5,
      category: 'packing',
      notes: 'For wrapping fragile items',
    },
    {
      name: 'Bubble Wrap (ft)',
      quantity: 30,
      category: 'packing',
      notes: 'For extra protection on fragile items',
    },
    {
      name: 'Packing Tape Rolls',
      quantity: 2,
      category: 'packing',
    },
    {
      name: 'Tape Dispenser',
      quantity: 1,
      category: 'tools',
    },
    {
      name: 'Box Cutter',
      quantity: 2,
      category: 'tools',
    },
    {
      name: 'Permanent Markers',
      quantity: 4,
      category: 'tools',
      notes: 'For labeling boxes',
    },
    {
      name: 'Moving Labels/Stickers',
      quantity: 20,
      category: 'miscellaneous',
      notes: 'Color-coded by room',
    },
  ],
  estimatedBoxes: {
    small: 3,
    medium: 4,
    large: 3,
  },
};

describe('SupplyList', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: mockSupplyData }),
    });
  });

  describe('loading state', () => {
    it('shows skeleton while loading', () => {
      mockFetch.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: () => Promise.resolve({ data: mockSupplyData }),
                }),
              100
            )
          )
      );

      render(<SupplyList projectId="project-1" />);
      // Should show a skeleton during loading
      expect(document.querySelector('.animate-pulse')).toBeInTheDocument();
    });
  });

  describe('rendering', () => {
    it('renders supply list header with title', async () => {
      render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Moving Supplies')).toBeInTheDocument();
      });
    });

    it('displays box summary badge', async () => {
      render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('10 boxes for 50 items')).toBeInTheDocument();
      });
    });

    it('displays box count breakdown', async () => {
      render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Small')).toBeInTheDocument();
        expect(screen.getByText('Medium')).toBeInTheDocument();
        expect(screen.getByText('Large')).toBeInTheDocument();
      });
    });

    it('displays supply categories', async () => {
      render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Boxes')).toBeInTheDocument();
        expect(screen.getByText('Packing Materials')).toBeInTheDocument();
        expect(screen.getByText('Tools')).toBeInTheDocument();
        expect(screen.getByText('Miscellaneous')).toBeInTheDocument();
      });
    });

    it('displays individual supply items with quantities', async () => {
      render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Small Boxes (16x12x12)')).toBeInTheDocument();
        expect(screen.getByText('Packing Tape Rolls')).toBeInTheDocument();
        expect(screen.getByText('Tape Dispenser')).toBeInTheDocument();
      });
    });

    it('displays supply notes where available', async () => {
      render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('For books, heavy items, fragile items')).toBeInTheDocument();
        expect(screen.getByText('For labeling boxes')).toBeInTheDocument();
      });
    });

    it('displays estimate disclaimer', async () => {
      render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText(/Estimates based on 50 tracked items/)).toBeInTheDocument();
      });
    });
  });

  describe('expand/collapse', () => {
    it('collapses content when header is clicked', async () => {
      render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Moving Supplies')).toBeInTheDocument();
      });

      // Content should be visible initially
      expect(screen.getByText('Boxes')).toBeInTheDocument();

      // Click to collapse
      const headerButton = screen.getByRole('button');
      fireEvent.click(headerButton);

      // Content should be hidden
      expect(screen.queryByText('Boxes')).not.toBeInTheDocument();
    });

    it('expands content when header is clicked again', async () => {
      render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Moving Supplies')).toBeInTheDocument();
      });

      // Click to collapse
      const headerButton = screen.getByRole('button');
      fireEvent.click(headerButton);

      // Click to expand
      fireEvent.click(headerButton);

      // Content should be visible again
      expect(screen.getByText('Boxes')).toBeInTheDocument();
    });
  });

  describe('error handling', () => {
    it('renders nothing when fetch fails', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Not found' }),
      });

      const { container } = render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(container.firstChild).toBeNull();
      });
    });

    it('renders nothing when data is null', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: null }),
      });

      const { container } = render(<SupplyList projectId="project-1" />);

      await waitFor(() => {
        expect(container.firstChild).toBeNull();
      });
    });
  });

  describe('API call', () => {
    it('fetches supply list for correct project', async () => {
      render(<SupplyList projectId="my-project-id" />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/moves/my-project-id/supplies');
      });
    });
  });
});

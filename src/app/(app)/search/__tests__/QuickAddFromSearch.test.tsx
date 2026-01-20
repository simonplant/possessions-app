/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

// Mock next/navigation
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockSearchParams = new URLSearchParams();
let mockHighlightParam: string | null = null;

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    refresh: jest.fn(),
  }),
  useSearchParams: () => ({
    get: (key: string) => {
      if (key === 'highlight') return mockHighlightParam;
      return mockSearchParams.get(key);
    },
  }),
}));

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: { src: string; alt: string; fill?: boolean; sizes?: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={props.src} alt={props.alt} className={props.className} data-testid="mock-image" />
  ),
}));

// Mock fetch API
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Import after mocks are set up
import SearchPage from '../page';

describe('Quick Add from Search (WF-016)', () => {
  const mockReplaceState = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockHighlightParam = null;

    // Mock window.history.replaceState
    window.history.replaceState = mockReplaceState;

    // Default fetch mocks
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/items/recent?limit=10') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ items: [] }),
        });
      }
      if (url === '/api/locations') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });
      }
      if (url.startsWith('/api/search')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ results: [], searchTimeMs: 5 }),
        });
      }
      if (url.startsWith('/api/items/')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            data: {
              id: '550e8400-e29b-41d4-a716-446655440000',
              name: 'Test Item',
              category: 'Electronics',
              images: [],
              state: 'ACTIVE',
            },
          }),
        });
      }
      return Promise.resolve({ ok: false });
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('AC1: "Add [search term]" option appears in empty search results', () => {
    it('shows "Add [query]" button when search has no results', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      // Wait for initial load
      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const searchInput = screen.getByRole('searchbox');
      await user.type(searchInput, 'Vintage Lamp');

      // Wait for debounce
      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      await waitFor(() => {
        const addButton = screen.getByTestId('quick-add-from-search');
        expect(addButton).toBeInTheDocument();
        expect(addButton).toHaveTextContent(/Add.*Vintage Lamp/);
      });
    });

    it('includes correct href with encoded search term and returnTo param', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const searchInput = screen.getByRole('searchbox');
      await user.type(searchInput, 'Coffee Table');

      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      await waitFor(() => {
        const addButton = screen.getByTestId('quick-add-from-search');
        const link = addButton.closest('a');
        expect(link).toHaveAttribute(
          'href',
          '/items/new?name=Coffee%20Table&returnTo=search'
        );
      });
    });
  });

  describe('AC2: Option pre-fills item name with search query', () => {
    it('URL includes the search query as the name parameter', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const searchInput = screen.getByRole('searchbox');
      await user.type(searchInput, 'Kitchen Mixer');

      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      await waitFor(() => {
        const addButton = screen.getByTestId('quick-add-from-search');
        const link = addButton.closest('a');
        expect(link?.getAttribute('href')).toContain('name=Kitchen%20Mixer');
      });
    });
  });

  describe('AC6: Option does not appear if search has results', () => {
    it('hides "Add" button when search returns results', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      // Override mock to return results
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/items/recent?limit=10') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ items: [] }),
          });
        }
        if (url === '/api/locations') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        if (url.startsWith('/api/search')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                results: [
                  {
                    id: 'item-1',
                    name: 'Vintage Lamp',
                    category: 'Lighting',
                    images: [],
                    state: 'ACTIVE',
                    matchType: 'exact',
                    matchScore: 100,
                  },
                ],
                searchTimeMs: 10,
              }),
          });
        }
        return Promise.resolve({ ok: false });
      });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const searchInput = screen.getByRole('searchbox');
      await user.type(searchInput, 'Vintage Lamp');

      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      await waitFor(() => {
        expect(screen.queryByTestId('quick-add-from-search')).not.toBeInTheDocument();
      });
    });
  });

  describe('AC10: Empty search query returns recent/popular items, not error', () => {
    it('shows recent items when search is empty', async () => {
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/items/recent?limit=10') {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                items: [
                  {
                    id: 'recent-1',
                    name: 'Recent Item 1',
                    category: 'Electronics',
                    images: [],
                    state: 'ACTIVE',
                    accessType: 'viewed',
                  },
                ],
              }),
          });
        }
        if (url === '/api/locations') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        return Promise.resolve({ ok: false });
      });

      render(<SearchPage />);

      await waitFor(() => {
        expect(screen.getByText('Recent Items')).toBeInTheDocument();
        expect(screen.getByText('Recent Item 1')).toBeInTheDocument();
      });

      // Quick add button should not appear without search query
      expect(screen.queryByTestId('quick-add-from-search')).not.toBeInTheDocument();
    });
  });

  describe('AC11: Special characters in search are escaped properly', () => {
    it('properly encodes special characters in the URL', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const searchInput = screen.getByRole('searchbox');
      await user.type(searchInput, 'TV & Sound System');

      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      await waitFor(() => {
        const addButton = screen.getByTestId('quick-add-from-search');
        const link = addButton.closest('a');
        // & should be encoded as %26
        expect(link?.getAttribute('href')).toContain('name=TV%20%26%20Sound%20System');
      });
    });

    it('handles quotes in search query', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const searchInput = screen.getByRole('searchbox');
      await user.type(searchInput, '"The Chair"');

      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      await waitFor(() => {
        const addButton = screen.getByTestId('quick-add-from-search');
        const link = addButton.closest('a');
        expect(link?.getAttribute('href')).toContain('name=%22The%20Chair%22');
      });
    });
  });

  describe('AC15: Edge cases handled gracefully', () => {
    it('trims whitespace from search query', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const searchInput = screen.getByRole('searchbox');
      await user.type(searchInput, '  Desk Lamp  ');

      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      await waitFor(() => {
        const addButton = screen.getByTestId('quick-add-from-search');
        expect(addButton).toHaveTextContent(/Add.*Desk Lamp/);
        const link = addButton.closest('a');
        expect(link?.getAttribute('href')).toContain('name=Desk%20Lamp');
      });
    });

    it('does not show add button for whitespace-only query', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const searchInput = screen.getByRole('searchbox');
      await user.type(searchInput, '   ');

      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      // Should show recent items, not add button
      expect(screen.queryByTestId('quick-add-from-search')).not.toBeInTheDocument();
    });
  });

  describe('AC4: After save, user returns to search showing new item', () => {
    it('shows success notification when returning with highlight param', async () => {
      // Set highlight param before render
      mockHighlightParam = '550e8400-e29b-41d4-a716-446655440000';

      render(<SearchPage />);

      // Wait for the fetch to be called with the item ID
      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/550e8400-e29b-41d4-a716-446655440000');
      });

      await waitFor(() => {
        const notification = screen.getByTestId('newly-added-item-card');
        expect(notification).toBeInTheDocument();
        // HTML entities &ldquo; and &rdquo; render as curly quotes
        expect(notification).toHaveTextContent(/Test Item.*added successfully/);
      }, { timeout: 3000 });
    });

    it('clears highlight from URL after showing notification', async () => {
      mockHighlightParam = '550e8400-e29b-41d4-a716-446655440000';

      render(<SearchPage />);

      await waitFor(() => {
        expect(mockReplaceState).toHaveBeenCalled();
      });
    });

    it('auto-dismisses notification after 5 seconds', async () => {
      mockHighlightParam = '550e8400-e29b-41d4-a716-446655440000';

      render(<SearchPage />);

      // Wait for the item to be fetched
      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/550e8400-e29b-41d4-a716-446655440000');
      });

      await waitFor(() => {
        expect(screen.getByTestId('newly-added-item-card')).toBeInTheDocument();
      }, { timeout: 3000 });

      // Advance timers by 5 seconds
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });

      await waitFor(() => {
        expect(screen.queryByTestId('newly-added-item-card')).not.toBeInTheDocument();
      });
    });

    it('allows manual dismissal of notification', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      mockHighlightParam = '550e8400-e29b-41d4-a716-446655440000';

      render(<SearchPage />);

      // Wait for the item to be fetched
      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/550e8400-e29b-41d4-a716-446655440000');
      });

      await waitFor(() => {
        expect(screen.getByTestId('newly-added-item-card')).toBeInTheDocument();
      });

      const dismissButton = screen.getByRole('button', { name: /dismiss notification/i });
      await user.click(dismissButton);

      await waitFor(() => {
        expect(screen.queryByTestId('newly-added-item-card')).not.toBeInTheDocument();
      });
    });

    it('provides link to view newly added item', async () => {
      mockHighlightParam = '550e8400-e29b-41d4-a716-446655440000';

      render(<SearchPage />);

      // Wait for the item to be fetched
      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/550e8400-e29b-41d4-a716-446655440000');
      });

      await waitFor(() => {
        const notification = screen.getByTestId('newly-added-item-card');
        const viewLink = notification.querySelector('a[href="/items/550e8400-e29b-41d4-a716-446655440000"]');
        expect(viewLink).toBeInTheDocument();
        expect(viewLink).toHaveTextContent('View item');
      }, { timeout: 3000 });
    });
  });

  describe('Accessibility', () => {
    it('has accessible add button with proper text', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const searchInput = screen.getByRole('searchbox');
      await user.type(searchInput, 'Lamp');

      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      await waitFor(() => {
        const addButton = screen.getByTestId('quick-add-from-search');
        // Should be a link wrapping the button
        expect(addButton).toBeInTheDocument();
      });
    });

    it('dismiss button has accessible label', async () => {
      mockHighlightParam = '550e8400-e29b-41d4-a716-446655440000';

      render(<SearchPage />);

      await waitFor(() => {
        const dismissButton = screen.getByRole('button', { name: /dismiss notification/i });
        expect(dismissButton).toBeInTheDocument();
      });
    });
  });
});

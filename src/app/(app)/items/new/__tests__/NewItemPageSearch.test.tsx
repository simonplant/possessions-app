/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

// Mock next/navigation
const mockPush = jest.fn();
const mockRefresh = jest.fn();
let mockSearchParams: URLSearchParams;

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
  useSearchParams: () => mockSearchParams,
}));

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: { src: string; alt: string; width?: number; height?: number; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={props.src} alt={props.alt} className={props.className} data-testid="mock-image" />
  ),
}));

// Mock BarcodeScanner
jest.mock('@/components/BarcodeScanner', () => ({
  BarcodeScanner: () => <div data-testid="barcode-scanner">Barcode Scanner</div>,
}));

// Mock fetch API
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Import after mocks are set up
import NewItemPage from '../page';
import { UserPreferencesProvider } from '@/contexts/UserPreferencesContext';

// Helper to render with required providers
const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <UserPreferencesProvider>
      {ui}
    </UserPreferencesProvider>
  );
};

describe('New Item Page - Quick Add from Search (WF-016)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchParams = new URLSearchParams();

    // Default fetch mocks
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/locations') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              data: [
                { id: 'prop-1', name: 'Home', type: 'home', locations: [] },
              ],
            }),
        });
      }
      if (url === '/api/containers') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });
      }
      if (url === '/api/items') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              data: { id: 'new-item-123', name: 'Test Item' },
            }),
        });
      }
      return Promise.resolve({ ok: false });
    });
  });

  describe('AC2: Option pre-fills item name with search query', () => {
    it('pre-fills the name field from URL parameter', async () => {
      mockSearchParams = new URLSearchParams('name=Vintage%20Lamp');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        const nameInput = screen.getByLabelText(/name/i);
        expect(nameInput).toHaveValue('Vintage Lamp');
      });
    });

    it('shows "Pre-filled from search" helper text', async () => {
      mockSearchParams = new URLSearchParams('name=Coffee%20Table');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        expect(screen.getByText('Pre-filled from search')).toBeInTheDocument();
      });
    });

    it('does not show helper text when name is not pre-filled', async () => {
      mockSearchParams = new URLSearchParams();

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        expect(screen.queryByText('Pre-filled from search')).not.toBeInTheDocument();
      });
    });
  });

  describe('AC3: Tap navigates to capture screen with name field populated', () => {
    it('allows editing the pre-filled name', async () => {
      const user = userEvent.setup();
      mockSearchParams = new URLSearchParams('name=Lamp');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        const nameInput = screen.getByLabelText(/name/i);
        expect(nameInput).toHaveValue('Lamp');
      });

      const nameInput = screen.getByLabelText(/name/i);
      await user.clear(nameInput);
      await user.type(nameInput, 'Vintage Brass Lamp');

      expect(nameInput).toHaveValue('Vintage Brass Lamp');
    });
  });

  describe('AC4: After save, user returns to search showing new item', () => {
    it('redirects to search with highlight param after save when returnTo=search', async () => {
      const user = userEvent.setup();
      mockSearchParams = new URLSearchParams('name=Test%20Item&returnTo=search');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        expect(screen.getByLabelText(/name/i)).toHaveValue('Test Item');
      });

      const submitButton = screen.getByRole('button', { name: /create item/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith('/search?highlight=new-item-123');
      });
    });

    it('redirects to /items when returnTo is not search', async () => {
      const user = userEvent.setup();
      mockSearchParams = new URLSearchParams('name=Test%20Item');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        expect(screen.getByLabelText(/name/i)).toHaveValue('Test Item');
      });

      const submitButton = screen.getByRole('button', { name: /create item/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith('/items');
      });
    });
  });

  describe('AC9: User can cancel workflow with confirmation', () => {
    it('cancel button returns to search when returnTo=search', async () => {
      mockSearchParams = new URLSearchParams('name=Test&returnTo=search');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        const cancelLink = screen.getByRole('link', { name: /cancel/i });
        expect(cancelLink).toHaveAttribute('href', '/search');
      });
    });

    it('cancel button returns to items when returnTo is not search', async () => {
      mockSearchParams = new URLSearchParams('name=Test');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        const cancelLink = screen.getByRole('link', { name: /cancel/i });
        expect(cancelLink).toHaveAttribute('href', '/items');
      });
    });
  });

  describe('AC11: Special characters in search are handled properly', () => {
    it('handles URL-encoded special characters in name param', async () => {
      mockSearchParams = new URLSearchParams('name=TV%20%26%20Sound%20System');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        const nameInput = screen.getByLabelText(/name/i);
        expect(nameInput).toHaveValue('TV & Sound System');
      });
    });

    it('handles quotes in name param', async () => {
      mockSearchParams = new URLSearchParams('name=%22The%20Chair%22');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        const nameInput = screen.getByLabelText(/name/i);
        expect(nameInput).toHaveValue('"The Chair"');
      });
    });
  });

  describe('AC15: Edge cases handled gracefully', () => {
    it('handles empty name parameter gracefully', async () => {
      mockSearchParams = new URLSearchParams('name=&returnTo=search');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        const nameInput = screen.getByLabelText(/name/i);
        expect(nameInput).toHaveValue('');
      });

      // Should not show "Pre-filled from search" for empty name
      expect(screen.queryByText('Pre-filled from search')).not.toBeInTheDocument();
    });

    it('falls back to /search when item creation response lacks ID', async () => {
      const user = userEvent.setup();
      mockSearchParams = new URLSearchParams('name=Test&returnTo=search');

      // Mock API to return response without ID
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/locations') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        if (url === '/api/containers') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        if (url === '/api/items') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: {} }), // No ID
          });
        }
        return Promise.resolve({ ok: false });
      });

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        expect(screen.getByLabelText(/name/i)).toHaveValue('Test');
      });

      const submitButton = screen.getByRole('button', { name: /create item/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith('/search');
      });
    });
  });

  describe('Form submission', () => {
    it('submits form with pre-filled name', async () => {
      const user = userEvent.setup();
      mockSearchParams = new URLSearchParams('name=Vintage%20Lamp&returnTo=search');

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        expect(screen.getByLabelText(/name/i)).toHaveValue('Vintage Lamp');
      });

      const submitButton = screen.getByRole('button', { name: /create item/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items', expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }));
      });
    });

    it('shows loading state during submission', async () => {
      const user = userEvent.setup();
      mockSearchParams = new URLSearchParams('name=Test&returnTo=search');

      // Delay the API response
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/locations') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        if (url === '/api/containers') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        if (url === '/api/items') {
          return new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: () => Promise.resolve({ data: { id: 'new-123' } }),
                }),
              100
            )
          );
        }
        return Promise.resolve({ ok: false });
      });

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        expect(screen.getByLabelText(/name/i)).toHaveValue('Test');
      });

      const submitButton = screen.getByRole('button', { name: /create item/i });
      await user.click(submitButton);

      expect(screen.getByRole('button', { name: /creating/i })).toBeInTheDocument();
    });

    it('shows error message on submission failure', async () => {
      const user = userEvent.setup();
      mockSearchParams = new URLSearchParams('name=Test&returnTo=search');

      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/locations') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        if (url === '/api/containers') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        if (url === '/api/items') {
          return Promise.resolve({
            ok: false,
            json: () => Promise.resolve({ error: 'Validation failed' }),
          });
        }
        return Promise.resolve({ ok: false });
      });

      renderWithProviders(<NewItemPage />);

      await waitFor(() => {
        expect(screen.getByLabelText(/name/i)).toHaveValue('Test');
      });

      const submitButton = screen.getByRole('button', { name: /create item/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Validation failed');
      });
    });
  });
});

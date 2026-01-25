/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

// Mock next/navigation
const mockPush = jest.fn();
const mockSearchParams = new URLSearchParams();

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
    refresh: jest.fn(),
  }),
  useSearchParams: () => ({
    get: (key: string) => mockSearchParams.get(key),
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

// Mock useSpeechRecognition hook
const mockStartListening = jest.fn();
const mockStopListening = jest.fn();
let mockIsListening = false;
let mockIsSupported = true;
let mockInterimTranscript = '';

jest.mock('@/hooks/useSpeechRecognition', () => ({
  useSpeechRecognition: (options: { onResult?: (transcript: string) => void }) => ({
    isListening: mockIsListening,
    isSupported: mockIsSupported,
    status: mockIsSupported ? 'idle' : 'unsupported',
    transcript: '',
    errorType: null,
    errorMessage: null,
    reset: jest.fn(),
    startListening: () => {
      mockIsListening = true;
      mockStartListening();
    },
    stopListening: () => {
      mockIsListening = false;
      mockStopListening();
    },
    interimTranscript: mockInterimTranscript,
    // Expose onResult for testing
    _triggerResult: (text: string) => options.onResult?.(text),
  }),
}));

// Mock fetch API
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Import after mocks are set up
import SearchPage from '../page';

describe('Conversational Search (UX-021)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockIsListening = false;
    mockIsSupported = true;
    mockInterimTranscript = '';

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
      if (url === '/api/chat') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            data: {
              message: 'Your passport is in the Office → Desk drawer',
              itemLinks: [
                { itemId: 'item-123', itemName: 'Passport', url: '/items/item-123' },
              ],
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

  describe('AC1: Search accepts natural language like "Where is my passport?"', () => {
    it('renders conversational search input with placeholder', async () => {
      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      expect(input).toBeInTheDocument();
      expect(input).toHaveAttribute('placeholder', 'Where is my passport?');
    });

    it('triggers conversational search when submitting question-like query', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      await user.type(input, 'Where is my passport?');

      const submitButton = screen.getByTestId('conversational-search-submit');
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/chat', expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ message: 'Where is my passport?' }),
        }));
      });
    });

    it('detects various question patterns', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      const questionPatterns = [
        'Where is my keys?',
        'Find my camera',
        "What's in the garage?",
        'Do I have a hammer?',
        'Show me my electronics',
        'Locate my charger',
      ];

      for (const question of questionPatterns) {
        jest.clearAllMocks();

        const { unmount } = render(<SearchPage />);

        await act(async () => {
          jest.advanceTimersByTime(100);
        });

        const input = screen.getByTestId('conversational-search-input');
        await user.clear(input);
        await user.type(input, question);

        const submitButton = screen.getByTestId('conversational-search-submit');
        await user.click(submitButton);

        await waitFor(() => {
          expect(mockFetch).toHaveBeenCalledWith('/api/chat', expect.anything());
        });

        unmount();
      }
    });
  });

  describe('AC2: Results show item with full location path', () => {
    it('displays AI response with location context', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      await user.type(input, 'Where is my passport?');

      const submitButton = screen.getByTestId('conversational-search-submit');
      await user.click(submitButton);

      await waitFor(() => {
        const result = screen.getByTestId('conversational-result');
        expect(result).toBeInTheDocument();
        expect(result).toHaveTextContent('Your passport is in the Office → Desk drawer');
      });
    });

    it('shows clickable item links', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      await user.type(input, 'Where is my passport?');

      const submitButton = screen.getByTestId('conversational-search-submit');
      await user.click(submitButton);

      await waitFor(() => {
        const result = screen.getByTestId('conversational-result');
        // Find the item link within the conversational result
        const itemLink = result.querySelector('a[href="/items/item-123"]');
        expect(itemLink).toBeInTheDocument();
        expect(itemLink).toHaveTextContent('Passport');
      });
    });
  });

  describe('AC3: Voice input button triggers speech recognition', () => {
    it('renders voice input button when supported', async () => {
      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      // Get all voice buttons and find the conversational one (has h-9 w-9 classes and aria-label 'Voice input')
      const voiceButtons = screen.getAllByTestId('voice-input-button');
      const conversationalVoiceButton = voiceButtons.find(
        (btn) => btn.getAttribute('aria-label') === 'Voice input'
      );
      expect(conversationalVoiceButton).toBeInTheDocument();
    });

    it('does not render voice button when not supported', async () => {
      mockIsSupported = false;

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      // The conversational voice button should not render when speech is not supported
      // The standard search voice button uses VoiceInputButton which also checks support
      const voiceButtons = screen.queryAllByTestId('voice-input-button');
      // All voice buttons should be hidden when not supported
      expect(voiceButtons.length).toBe(0);
    });

    it('starts listening when voice button is clicked', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      // Get the conversational voice button (has aria-label 'Voice input')
      const voiceButtons = screen.getAllByTestId('voice-input-button');
      const conversationalVoiceButton = voiceButtons.find(
        (btn) => btn.getAttribute('aria-label') === 'Voice input'
      );
      await user.click(conversationalVoiceButton!);

      expect(mockStartListening).toHaveBeenCalled();
    });

    it('has proper aria-label for voice button', async () => {
      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      // Get the conversational voice button (has aria-label 'Voice input')
      const voiceButtons = screen.getAllByTestId('voice-input-button');
      const conversationalVoiceButton = voiceButtons.find(
        (btn) => btn.getAttribute('aria-label') === 'Voice input'
      );
      expect(conversationalVoiceButton).toHaveAttribute('aria-label', 'Voice input');
    });
  });

  describe('AC4: Standard keyword search still works', () => {
    it('falls back to standard search for non-question queries', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      // Type in the standard search input
      const standardInput = screen.getByRole('searchbox');
      await user.type(standardInput, 'passport');

      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      await waitFor(() => {
        // Should call search API, not chat API
        expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('/api/search?q=passport'));
        expect(mockFetch).not.toHaveBeenCalledWith('/api/chat', expect.anything());
      });
    });

    it('can dismiss conversational result and use standard search', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      await user.type(input, 'Where is my passport?');

      const submitButton = screen.getByTestId('conversational-search-submit');
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByTestId('conversational-result')).toBeInTheDocument();
      });

      // Wait for the loading to complete so we can see the dismiss button
      await waitFor(() => {
        expect(screen.getByText('Your passport is in the Office → Desk drawer')).toBeInTheDocument();
      });

      // Find the dismiss button within the conversational result
      const dismissButton = screen.getByRole('button', { name: /try standard search instead/i });
      expect(dismissButton).toBeInTheDocument();
      await user.click(dismissButton);

      await waitFor(() => {
        expect(screen.queryByTestId('conversational-result')).not.toBeInTheDocument();
      });
    });
  });

  describe('AC5: Mobile-optimized with large touch targets', () => {
    it('has minimum touch target size for voice button', async () => {
      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      // Get all voice buttons and find the conversational one (the original button with h-9 class)
      const voiceButtons = screen.getAllByTestId('voice-input-button');
      const conversationalVoiceButton = voiceButtons.find(
        (btn) => btn.classList.contains('h-9') && btn.classList.contains('w-9')
      );
      // Button should have at least 36px height (h-9 = 2.25rem = 36px)
      expect(conversationalVoiceButton).toHaveClass('h-9', 'w-9');
    });

    it('has minimum touch target size for submit button', async () => {
      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const submitButton = screen.getByTestId('conversational-search-submit');
      expect(submitButton).toHaveClass('min-h-[48px]', 'min-w-[48px]');
    });

    it('has appropriately sized input field', async () => {
      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      expect(input).toHaveClass('min-h-[48px]');
    });
  });

  describe('AC6: All code passes TypeScript strict mode', () => {
    // This is verified by the type-check build step, but we can test basic rendering
    it('renders without errors', async () => {
      expect(() => render(<SearchPage />)).not.toThrow();

      await act(async () => {
        jest.advanceTimersByTime(100);
      });
    });
  });

  describe('Loading and error states', () => {
    it('shows loading state while conversational search is processing', async () => {
      // Delay the chat response
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/chat') {
          return new Promise((resolve) => {
            setTimeout(() => {
              resolve({
                ok: true,
                json: () => Promise.resolve({
                  data: { message: 'Found it!', itemLinks: [] },
                }),
              });
            }, 1000);
          });
        }
        // Default responses for other endpoints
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
        return Promise.resolve({ ok: false });
      });

      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      await user.type(input, 'Where is my camera?');

      const submitButton = screen.getByTestId('conversational-search-submit');
      await user.click(submitButton);

      // Should show loading state
      await waitFor(() => {
        expect(screen.getByText('Finding your items...')).toBeInTheDocument();
      });
    });

    it('falls back to standard search on chat API error', async () => {
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/chat') {
          return Promise.resolve({ ok: false });
        }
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
        return Promise.resolve({ ok: false });
      });

      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      await user.type(input, 'Where is my camera?');

      const submitButton = screen.getByTestId('conversational-search-submit');
      await user.click(submitButton);

      await waitFor(() => {
        // Should not show conversational result
        expect(screen.queryByTestId('conversational-result')).not.toBeInTheDocument();
      });
    });
  });

  describe('Helper text and UX', () => {
    it('shows example queries as helper text', async () => {
      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      expect(screen.getByText(/Where is my passport/)).toBeInTheDocument();
      expect(screen.getByText(/What's in the garage/)).toBeInTheDocument();
      expect(screen.getByText(/Find my camera/)).toBeInTheDocument();
    });

    it('has accessible form with proper labels', async () => {
      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      expect(input).toHaveAttribute('aria-label', 'Ask about your items');
      expect(input).toHaveAttribute('aria-describedby', 'conversational-search-help');
    });
  });

  describe('Form submission', () => {
    it('submits on Enter key press', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      await user.type(input, 'Where is my keys?{enter}');

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/chat', expect.anything());
      });
    });

    it('disables submit button when input is empty', async () => {
      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const submitButton = screen.getByTestId('conversational-search-submit');
      expect(submitButton).toBeDisabled();
    });

    it('disables submit button while loading', async () => {
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/chat') {
          return new Promise(() => {}); // Never resolves
        }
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
        return Promise.resolve({ ok: false });
      });

      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<SearchPage />);

      await act(async () => {
        jest.advanceTimersByTime(100);
      });

      const input = screen.getByTestId('conversational-search-input');
      await user.type(input, 'Where is my camera?');

      const submitButton = screen.getByTestId('conversational-search-submit');
      await user.click(submitButton);

      await waitFor(() => {
        expect(submitButton).toBeDisabled();
      });
    });
  });
});

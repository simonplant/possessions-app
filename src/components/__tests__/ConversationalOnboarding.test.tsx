/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ConversationalOnboarding } from '../ConversationalOnboarding';

// Mock next/navigation
const mockPush = jest.fn();
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

// Mock error-logger
jest.mock('@/lib/error-logger', () => ({
  logWarning: jest.fn(),
  logError: jest.fn(),
}));

// Mock capture-performance
jest.mock('@/lib/capture-performance', () => ({
  compressImage: jest.fn().mockResolvedValue({ data: 'compressed-data' }),
}));

// Mock onboarding-performance
jest.mock('@/lib/onboarding-performance', () => ({
  markStepStart: jest.fn(),
  markStepComplete: jest.fn(),
  markOnboardingCompleted: jest.fn(),
}));

// Mock scrollIntoView which is not available in jsdom
Element.prototype.scrollIntoView = jest.fn();

describe('ConversationalOnboarding', () => {
  const defaultProps = {
    isOpen: true,
    onClose: jest.fn(),
    onComplete: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('renders nothing when isOpen is false', () => {
    render(<ConversationalOnboarding {...defaultProps} isOpen={false} />);
    expect(screen.queryByText(/setup assistant/i)).not.toBeInTheDocument();
  });

  it('shows setup assistant header when open', () => {
    render(<ConversationalOnboarding {...defaultProps} />);
    expect(screen.getByText('Setup Assistant')).toBeInTheDocument();
  });

  it('starts with welcome message', async () => {
    render(<ConversationalOnboarding {...defaultProps} />);

    // Fast-forward timers to see messages
    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(
        screen.getByText(/I'm here to help you set up your home inventory/i)
      ).toBeInTheDocument();
    });
  });

  it('shows address input prompt after welcome', async () => {
    render(<ConversationalOnboarding {...defaultProps} />);

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByText(/What's your address/i)).toBeInTheDocument();
    });

    // Should show input field
    expect(screen.getByPlaceholderText(/enter your address/i)).toBeInTheDocument();
  });

  it('has a close button', () => {
    render(<ConversationalOnboarding {...defaultProps} />);
    const closeButton = screen.getByRole('button', { name: /close/i });
    expect(closeButton).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', () => {
    const onClose = jest.fn();
    render(<ConversationalOnboarding {...defaultProps} onClose={onClose} />);

    const closeButton = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeButton);

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('ConversationalOnboarding Address Flow', () => {
  const defaultProps = {
    isOpen: true,
    onClose: jest.fn(),
    onComplete: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('submits address and creates location', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: { id: 'location-123', name: 'Oak Street' },
        }),
    });

    render(<ConversationalOnboarding {...defaultProps} />);

    // Wait for address input to appear
    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/enter your address/i)).toBeInTheDocument();
    });

    // Enter address
    const input = screen.getByPlaceholderText(/enter your address/i);
    fireEvent.change(input, { target: { value: '123 Oak Street, Denver, CO' } });

    // Submit
    const nextButton = screen.getByRole('button', { name: /next/i });
    fireEvent.click(nextButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/locations', expect.any(Object));
    });
  });

  it('generates home name from address', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: { id: 'location-123', name: 'Oak Street' },
        }),
    });

    render(<ConversationalOnboarding {...defaultProps} />);

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/enter your address/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/enter your address/i);
    fireEvent.change(input, { target: { value: '456 Pine Road' } });

    const nextButton = screen.getByRole('button', { name: /next/i });
    fireEvent.click(nextButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/locations',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('Pine Road'),
        })
      );
    });
  });
});

describe('ConversationalOnboarding Room Selection', () => {
  const defaultProps = {
    isOpen: true,
    onClose: jest.fn(),
    onComplete: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    // Mock successful location creation
    global.fetch = jest.fn().mockImplementation((url) => {
      if (url === '/api/locations') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: { id: 'location-123' } }),
        });
      }
      if (typeof url === 'string' && url.includes('/areas')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({ data: { id: `area-${Math.random().toString(36).slice(2)}` } }),
        });
      }
      return Promise.reject(new Error('Unknown URL'));
    });
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('shows room suggestions after location is created', async () => {
    render(<ConversationalOnboarding {...defaultProps} />);

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/enter your address/i)).toBeInTheDocument();
    });

    // Submit address
    const input = screen.getByPlaceholderText(/enter your address/i);
    fireEvent.change(input, { target: { value: '123 Main St' } });
    fireEvent.click(screen.getByRole('button', { name: /next/i }));

    // Wait for room suggestions
    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
      expect(screen.getByText('Kitchen')).toBeInTheDocument();
      expect(screen.getByText('Bedroom')).toBeInTheDocument();
      expect(screen.getByText('Bathroom')).toBeInTheDocument();
    });
  });

  it('allows toggling room selection', async () => {
    render(<ConversationalOnboarding {...defaultProps} />);

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/enter your address/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/enter your address/i);
    fireEvent.change(input, { target: { value: '123 Main St' } });
    fireEvent.click(screen.getByRole('button', { name: /next/i }));

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Toggle Garage
    const garageButton = screen.getByText('Garage').closest('button');
    if (garageButton) {
      fireEvent.click(garageButton);
    }

    // Garage should now be in selected state
    expect(garageButton).toHaveClass('bg-primary/10');
  });
});

describe('ConversationalOnboarding Completion', () => {
  const defaultProps = {
    isOpen: true,
    onClose: jest.fn(),
    onComplete: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('shows completion options with navigation buttons', async () => {
    // Mock all API calls for full flow
    global.fetch = jest.fn().mockImplementation((url) => {
      if (url === '/api/locations') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: { id: 'location-123' } }),
        });
      }
      if (typeof url === 'string' && url.includes('/areas')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: { id: 'area-123' } }),
        });
      }
      return Promise.reject(new Error('Unknown URL'));
    });

    render(<ConversationalOnboarding {...defaultProps} />);

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/enter your address/i)).toBeInTheDocument();
    });

    // Submit address
    const input = screen.getByPlaceholderText(/enter your address/i);
    fireEvent.change(input, { target: { value: '123 Main St' } });
    fireEvent.click(screen.getByRole('button', { name: /next/i }));

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    // Wait for room suggestions
    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    // Confirm rooms
    fireEvent.click(screen.getByRole('button', { name: /add.*room/i }));

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    // Should show first item prompt
    await waitFor(() => {
      expect(screen.getByText(/take photo/i)).toBeInTheDocument();
    });

    // Skip item capture
    fireEvent.click(screen.getByText(/skip for now/i));

    act(() => {
      jest.advanceTimersByTime(500);
    });

    // Should show completion state with navigation options
    await waitFor(() => {
      expect(screen.getByText(/go to dashboard/i)).toBeInTheDocument();
      expect(screen.getByText(/add another item/i)).toBeInTheDocument();
      expect(screen.getByText(/view your home/i)).toBeInTheDocument();
    });
  });

  it('navigates to dashboard when Done is clicked', async () => {
    global.fetch = jest.fn().mockImplementation((url) => {
      if (url === '/api/locations') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: { id: 'location-123' } }),
        });
      }
      if (typeof url === 'string' && url.includes('/areas')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: { id: 'area-123' } }),
        });
      }
      return Promise.reject(new Error('Unknown URL'));
    });

    const onClose = jest.fn();
    render(<ConversationalOnboarding {...defaultProps} onClose={onClose} />);

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/enter your address/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/enter your address/i);
    fireEvent.change(input, { target: { value: '123 Main St' } });
    fireEvent.click(screen.getByRole('button', { name: /next/i }));

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByText('Living Room')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /add.*room/i }));

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByText(/take photo/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/skip for now/i));

    act(() => {
      jest.advanceTimersByTime(500);
    });

    await waitFor(() => {
      expect(screen.getByText(/done/i)).toBeInTheDocument();
    });

    // Click Done button
    fireEvent.click(screen.getByRole('button', { name: /done/i }));

    expect(onClose).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('/');
  });
});

describe('NewUserWelcome', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('imports and can be used', async () => {
    const { NewUserWelcome } = await import('../NewUserWelcome');
    render(<NewUserWelcome />);

    expect(screen.getByText(/welcome to your inventory/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start setup/i })).toBeInTheDocument();
  });

  it('opens conversational onboarding when clicked', async () => {
    const { NewUserWelcome } = await import('../NewUserWelcome');
    render(<NewUserWelcome />);

    fireEvent.click(screen.getByRole('button', { name: /start setup/i }));

    // The ConversationalOnboarding should now be visible
    expect(screen.getByText('Setup Assistant')).toBeInTheDocument();
  });
});

/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QRScanner, parseContainerQR } from '../QRScanner';

// Mock html5-qrcode
const mockStart = jest.fn();
const mockStop = jest.fn();
const mockGetState = jest.fn();

jest.mock('html5-qrcode', () => ({
  Html5Qrcode: jest.fn().mockImplementation(() => ({
    start: mockStart,
    stop: mockStop,
    getState: mockGetState,
  })),
}));

// Mock Web Audio API
const mockOscillatorConnect = jest.fn();
const mockOscillatorStart = jest.fn();
const mockOscillatorStop = jest.fn();
const mockGainConnect = jest.fn();

const mockAudioContext = {
  createOscillator: jest.fn(() => ({
    connect: mockOscillatorConnect,
    start: mockOscillatorStart,
    stop: mockOscillatorStop,
    frequency: { value: 0 },
    type: 'sine',
  })),
  createGain: jest.fn(() => ({
    connect: mockGainConnect,
    gain: { value: 0 },
  })),
  destination: {},
  currentTime: 0,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
(global as any).AudioContext = jest.fn(() => mockAudioContext);

describe('parseContainerQR', () => {
  it('parses valid app QR code with container ID', () => {
    const result = parseContainerQR('possessions://container/abc123');
    expect(result.isAppQR).toBe(true);
    expect(result.containerId).toBe('abc123');
    expect(result.text).toBe('possessions://container/abc123');
  });

  it('parses valid app QR code with UUID container ID', () => {
    const result = parseContainerQR('possessions://container/550e8400-e29b-41d4-a716-446655440000');
    expect(result.isAppQR).toBe(true);
    expect(result.containerId).toBe('550e8400-e29b-41d4-a716-446655440000');
  });

  it('trims whitespace from QR code text', () => {
    const result = parseContainerQR('  possessions://container/abc123  ');
    expect(result.isAppQR).toBe(true);
    expect(result.containerId).toBe('abc123');
  });

  it('returns isAppQR false for non-app QR codes', () => {
    const result = parseContainerQR('https://example.com');
    expect(result.isAppQR).toBe(false);
    expect(result.containerId).toBeUndefined();
    expect(result.text).toBe('https://example.com');
  });

  it('returns isAppQR false for empty container ID', () => {
    const result = parseContainerQR('possessions://container/');
    expect(result.isAppQR).toBe(false);
    expect(result.containerId).toBeUndefined();
  });

  it('returns isAppQR false for plain text', () => {
    const result = parseContainerQR('just some text');
    expect(result.isAppQR).toBe(false);
    expect(result.text).toBe('just some text');
  });

  it('handles empty string', () => {
    const result = parseContainerQR('');
    expect(result.isAppQR).toBe(false);
    expect(result.text).toBe('');
  });
});

describe('QRScanner', () => {
  const mockOnScan = jest.fn();
  const mockOnClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockStart.mockResolvedValue(undefined);
    mockStop.mockResolvedValue(undefined);
    mockGetState.mockReturnValue(2); // SCANNING state
  });

  it('renders without errors', () => {
    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);
    expect(screen.getByText('Scan Container QR')).toBeInTheDocument();
  });

  it('displays header with QR icon and title', () => {
    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);
    expect(screen.getByText('Scan Container QR')).toBeInTheDocument();
  });

  it('has close button with accessible label', () => {
    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);
    const closeButton = screen.getByRole('button', { name: 'Close scanner' });
    expect(closeButton).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', async () => {
    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);
    const closeButton = screen.getByRole('button', { name: 'Close scanner' });
    fireEvent.click(closeButton);
    await waitFor(() => {
      expect(mockOnClose).toHaveBeenCalled();
    });
  });

  it('shows starting camera message initially', () => {
    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);
    expect(screen.getByText('Starting camera...')).toBeInTheDocument();
  });

  it('initializes html5-qrcode scanner', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Html5Qrcode } = require('html5-qrcode');
    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(Html5Qrcode).toHaveBeenCalled();
    });
  });

  it('starts scanner with environment camera', async () => {
    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalledWith(
        { facingMode: 'environment' },
        expect.objectContaining({
          fps: 10,
          qrbox: { width: 250, height: 250 },
        }),
        expect.any(Function),
        expect.any(Function)
      );
    });
  });

  it('shows scanning hint when scanner is running', async () => {
    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(screen.getByText('Point camera at a container QR code')).toBeInTheDocument();
    });
  });

  it('close button has minimum 44px touch target', () => {
    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);
    const closeButton = screen.getByRole('button', { name: 'Close scanner' });
    expect(closeButton).toHaveClass('min-h-[44px]', 'min-w-[44px]');
  });

  it('displays error message when camera access fails', async () => {
    mockStart.mockRejectedValue(new Error('Permission denied'));

    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByText('Camera Error')).toBeInTheDocument();
    });

    expect(screen.getByText(/Camera access denied/i)).toBeInTheDocument();
  });

  it('shows retry button on error', async () => {
    mockStart.mockRejectedValue(new Error('Camera error'));

    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Try Again/i })).toBeInTheDocument();
    });
  });

  it('shows cancel button on error', async () => {
    mockStart.mockRejectedValue(new Error('Camera error'));

    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    });
  });

  it('handles no camera found error', async () => {
    mockStart.mockRejectedValue(new Error('NotFoundError: No device'));

    render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByText(/No camera found/i)).toBeInTheDocument();
    });
  });

  it('stops scanner on unmount', async () => {
    const { unmount } = render(<QRScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalled();
    });

    unmount();

    // Stop is called during cleanup
    await waitFor(() => {
      expect(mockStop).toHaveBeenCalled();
    });
  });
});

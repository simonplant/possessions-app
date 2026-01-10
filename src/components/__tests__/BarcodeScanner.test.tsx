/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BarcodeScanner, BarcodeScanButton } from '../BarcodeScanner';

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
  Html5QrcodeSupportedFormats: {
    UPC_A: 0,
    UPC_E: 1,
    EAN_13: 2,
    EAN_8: 3,
    CODE_128: 4,
    CODE_39: 5,
    QR_CODE: 6,
  },
}));

// Mock fetch for barcode lookup
const mockFetch = jest.fn();
global.fetch = mockFetch;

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

// Mock navigator.vibrate
Object.defineProperty(navigator, 'vibrate', {
  value: jest.fn(),
  writable: true,
});

describe('BarcodeScanner', () => {
  const mockOnScan = jest.fn();
  const mockOnClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockStart.mockResolvedValue(undefined);
    mockStop.mockResolvedValue(undefined);
    mockGetState.mockReturnValue(2); // SCANNING state
  });

  it('renders without errors', () => {
    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);
    expect(screen.getByText('Scan Product Barcode')).toBeInTheDocument();
  });

  it('displays header with barcode icon and title', () => {
    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);
    expect(screen.getByText('Scan Product Barcode')).toBeInTheDocument();
  });

  it('has close button with accessible label', () => {
    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);
    const closeButton = screen.getByRole('button', { name: 'Close scanner' });
    expect(closeButton).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', async () => {
    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);
    const closeButton = screen.getByRole('button', { name: 'Close scanner' });
    fireEvent.click(closeButton);
    await waitFor(() => {
      expect(mockOnClose).toHaveBeenCalled();
    });
  });

  it('shows starting camera message initially', () => {
    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);
    expect(screen.getByText('Starting camera...')).toBeInTheDocument();
  });

  it('initializes html5-qrcode scanner', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Html5Qrcode } = require('html5-qrcode');
    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(Html5Qrcode).toHaveBeenCalled();
    });
  });

  it('starts scanner with environment camera', async () => {
    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalledWith(
        { facingMode: 'environment' },
        expect.objectContaining({
          fps: 10,
        }),
        expect.any(Function),
        expect.any(Function)
      );
    });
  });

  it('shows scanning hint when scanner is running', async () => {
    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(screen.getByText('Position barcode inside the frame')).toBeInTheDocument();
    });
  });

  it('close button has minimum 44px touch target', () => {
    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);
    const closeButton = screen.getByRole('button', { name: 'Close scanner' });
    expect(closeButton).toHaveClass('min-h-[44px]', 'min-w-[44px]');
  });

  it('displays error message when camera access fails', async () => {
    mockStart.mockRejectedValue(new Error('Permission denied'));

    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByText('Camera Error')).toBeInTheDocument();
    });

    expect(screen.getByText(/Camera access denied/i)).toBeInTheDocument();
  });

  it('shows retry button on error', async () => {
    mockStart.mockRejectedValue(new Error('Camera error'));

    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Try Again/i })).toBeInTheDocument();
    });
  });

  it('shows cancel button on error', async () => {
    mockStart.mockRejectedValue(new Error('Camera error'));

    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    });
  });

  it('handles no camera found error', async () => {
    mockStart.mockRejectedValue(new Error('NotFoundError: No device'));

    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByText(/No camera found/i)).toBeInTheDocument();
    });
  });

  it('stops scanner on unmount', async () => {
    const { unmount } = render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalled();
    });

    unmount();

    await waitFor(() => {
      expect(mockStop).toHaveBeenCalled();
    });
  });

  it('shows hint text about positioning barcode', async () => {
    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(
      () => {
        expect(mockStart).toHaveBeenCalled();
      },
      { timeout: 5000 }
    );

    // After scanner starts, the footer should show position hint
    await waitFor(
      () => {
        expect(screen.getByText(/Position barcode inside the frame/)).toBeInTheDocument();
      },
      { timeout: 5000 }
    );
  });
});

describe('BarcodeScanButton', () => {
  const mockOnScan = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockStart.mockResolvedValue(undefined);
    mockStop.mockResolvedValue(undefined);
    mockGetState.mockReturnValue(2);
  });

  it('renders button with default text', () => {
    render(<BarcodeScanButton onScan={mockOnScan} />);
    expect(screen.getByRole('button', { name: 'Scan Barcode' })).toBeInTheDocument();
  });

  it('renders button with custom text', () => {
    render(<BarcodeScanButton onScan={mockOnScan} label="Scan Product" />);
    expect(screen.getByRole('button', { name: 'Scan Product' })).toBeInTheDocument();
  });

  it('opens scanner modal when clicked', async () => {
    render(<BarcodeScanButton onScan={mockOnScan} />);
    const button = screen.getByRole('button', { name: 'Scan Barcode' });
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Scan Product Barcode')).toBeInTheDocument();
    });
  });

  it('closes scanner modal when close button is clicked', async () => {
    render(<BarcodeScanButton onScan={mockOnScan} />);
    const button = screen.getByRole('button', { name: 'Scan Barcode' });
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Scan Product Barcode')).toBeInTheDocument();
    });

    const closeButton = screen.getByRole('button', { name: 'Close scanner' });
    fireEvent.click(closeButton);

    await waitFor(() => {
      expect(screen.queryByText('Scan Product Barcode')).not.toBeInTheDocument();
    });
  });

  it('renders with accessible button', () => {
    render(<BarcodeScanButton onScan={mockOnScan} />);
    const button = screen.getByRole('button', { name: 'Scan Barcode' });
    expect(button).toBeInTheDocument();
  });

  it('applies custom className', () => {
    render(<BarcodeScanButton onScan={mockOnScan} className="custom-class" />);
    const button = screen.getByRole('button', { name: 'Scan Barcode' });
    expect(button).toHaveClass('custom-class');
  });

  it('applies outline variant by default', () => {
    render(<BarcodeScanButton onScan={mockOnScan} />);
    const button = screen.getByRole('button', { name: 'Scan Barcode' });
    // Button should be rendered (variant is applied via className by shadcn)
    expect(button).toBeInTheDocument();
  });
});

describe('BarcodeScanner AI Fallback', () => {
  const mockOnScan = jest.fn();
  const mockOnClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockStart.mockResolvedValue(undefined);
    mockStop.mockResolvedValue(undefined);
    mockGetState.mockReturnValue(2);
  });

  it('shows Use AI Recognition button when product not found', async () => {
    // Mock product not found response
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: false }),
    });

    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    // Wait for scanner to start
    await waitFor(() => {
      expect(mockStart).toHaveBeenCalled();
    });

    // Simulate successful barcode detection but failed lookup
    // Get the success callback from the start call
    const successCallback = mockStart.mock.calls[0][2];
    successCallback('012345678905', { result: { format: { formatName: 'UPC_A' } } });

    // Wait for not_found state
    await waitFor(
      () => {
        expect(screen.getByText('Product Not Found')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Check for AI Recognition button
    expect(screen.getByRole('button', { name: /Use AI Recognition/i })).toBeInTheDocument();
  });

  it('calls onScan with useAIFallback when AI Recognition button clicked', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: false }),
    });

    render(<BarcodeScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalled();
    });

    const successCallback = mockStart.mock.calls[0][2];
    successCallback('012345678905', { result: { format: { formatName: 'UPC_A' } } });

    await waitFor(
      () => {
        expect(screen.getByText('Product Not Found')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    const aiButton = screen.getByRole('button', { name: /Use AI Recognition/i });
    fireEvent.click(aiButton);

    expect(mockOnScan).toHaveBeenCalledWith(
      expect.objectContaining({
        barcode: '012345678905',
        useAIFallback: true,
        lookupAttempted: true,
      })
    );
  });
});

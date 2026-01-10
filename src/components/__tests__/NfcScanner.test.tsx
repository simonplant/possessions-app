/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NfcScanner } from '../NfcScanner';
import type { NfcReadResult } from '@/services/nfc';

// Mock the getNfcScanner function
const mockIsAvailable = jest.fn();
const mockIsEnabled = jest.fn();
const mockStartReading = jest.fn();
const mockStopReading = jest.fn();

jest.mock('@/services/nfc', () => ({
  getNfcScanner: () => ({
    isAvailable: mockIsAvailable,
    isEnabled: mockIsEnabled,
    startReading: mockStartReading,
    stopReading: mockStopReading,
  }),
}));

// Mock AudioContext for success sound
const mockOscillator = {
  connect: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  frequency: { value: 0 },
  type: 'sine' as OscillatorType,
};

const mockGainNode = {
  connect: jest.fn(),
  gain: { value: 0 },
};

const mockAudioContext = {
  createOscillator: jest.fn(() => mockOscillator),
  createGain: jest.fn(() => mockGainNode),
  destination: {},
  currentTime: 0,
};

Object.defineProperty(window, 'AudioContext', {
  writable: true,
  value: jest.fn(() => mockAudioContext),
});

describe('NfcScanner', () => {
  const mockOnScan = jest.fn();
  const mockOnClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    // Default mocks
    mockIsAvailable.mockResolvedValue(true);
    mockIsEnabled.mockResolvedValue(true);
    mockStartReading.mockResolvedValue({ success: true });
    mockStopReading.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders without errors', async () => {
    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    expect(screen.getByText('Scan NFC Tag')).toBeInTheDocument();
  });

  it('shows initializing state initially', async () => {
    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    expect(screen.getByText('Initializing NFC...')).toBeInTheDocument();
  });

  it('shows scanning state when NFC is available and enabled', async () => {
    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    // Advance past initial delay
    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
    });

    expect(screen.getByText(/Hold your phone near the container's NFC tag/)).toBeInTheDocument();
  });

  it('shows unavailable state when NFC is not available', async () => {
    mockIsAvailable.mockResolvedValue(false);

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('NFC Not Available')).toBeInTheDocument();
    });

    expect(screen.getByText(/not available on this device/)).toBeInTheDocument();
  });

  it('shows error state when NFC is disabled', async () => {
    mockIsEnabled.mockResolvedValue(false);

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('NFC Error')).toBeInTheDocument();
    });

    expect(screen.getByText(/NFC is disabled/)).toBeInTheDocument();
  });

  it('shows error state when startReading fails', async () => {
    mockStartReading.mockResolvedValue({ success: false, error: 'Permission denied' });

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('NFC Error')).toBeInTheDocument();
    });

    expect(screen.getByText('Permission denied')).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', async () => {
    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    const closeButton = screen.getByRole('button', { name: /Close scanner/i });
    fireEvent.click(closeButton);

    await waitFor(() => {
      expect(mockOnClose).toHaveBeenCalled();
    });
  });

  it('has accessible close button with aria-label', () => {
    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    const closeButton = screen.getByRole('button', { name: /Close scanner/i });
    expect(closeButton).toBeInTheDocument();
  });

  it('close button has minimum 44px touch target', () => {
    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    const closeButton = screen.getByRole('button', { name: /Close scanner/i });
    expect(closeButton).toHaveClass('min-h-[44px]');
    expect(closeButton).toHaveClass('min-w-[44px]');
  });

  it('shows success state on valid app tag scan', async () => {
    let scanCallback: ((result: NfcReadResult) => void) | undefined;
    mockStartReading.mockImplementation((callback: (result: NfcReadResult) => void) => {
      scanCallback = callback;
      return Promise.resolve({ success: true });
    });

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
    });

    // Simulate a successful scan
    await act(async () => {
      scanCallback?.({
        success: true,
        tagId: 'NFC-ABC123',
        payload: 'possessions://container/container-1',
        isAppTag: true,
        containerId: 'container-1',
        readAt: new Date(),
      });
    });

    await waitFor(() => {
      expect(screen.getByText('Container Found!')).toBeInTheDocument();
    });
  });

  it('shows unknown tag state when tag is not recognized', async () => {
    let scanCallback: ((result: NfcReadResult) => void) | undefined;
    mockStartReading.mockImplementation((callback: (result: NfcReadResult) => void) => {
      scanCallback = callback;
      return Promise.resolve({ success: true });
    });

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} autoClose={false} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
    });

    // Simulate an unknown tag scan
    await act(async () => {
      scanCallback?.({
        success: true,
        tagId: 'NFC-UNKNOWN',
        payload: 'some random data',
        isAppTag: false,
        readAt: new Date(),
      });
    });

    await waitFor(() => {
      expect(screen.getByText('NFC Tag Scanned')).toBeInTheDocument();
      expect(screen.getByText(/not linked to a container yet/)).toBeInTheDocument();
    });

    // Should show tag ID
    expect(screen.getByText(/Tag ID:/)).toBeInTheDocument();
  });

  it('shows retry button on error', async () => {
    mockStartReading.mockResolvedValue({ success: false, error: 'NFC error occurred' });

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('NFC Error')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /Try Again/i })).toBeInTheDocument();
  });

  it('retry button restarts scanning', async () => {
    mockStartReading.mockResolvedValueOnce({ success: false, error: 'NFC error' });
    mockStartReading.mockResolvedValueOnce({ success: true });

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('NFC Error')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Try Again/i }));

    await waitFor(() => {
      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
    });

    expect(mockStartReading).toHaveBeenCalledTimes(2);
  });

  it('shows QR fallback button when NFC unavailable', async () => {
    mockIsAvailable.mockResolvedValue(false);

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Use QR Code Instead/i })).toBeInTheDocument();
    });
  });

  it('calls stopReading on unmount', async () => {
    const { unmount } = render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    unmount();

    expect(mockStopReading).toHaveBeenCalled();
  });

  it('has scan again button for unknown tags', async () => {
    let scanCallback: ((result: NfcReadResult) => void) | undefined;
    mockStartReading.mockImplementation((callback: (result: NfcReadResult) => void) => {
      scanCallback = callback;
      return Promise.resolve({ success: true });
    });

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} autoClose={false} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
    });

    // Simulate an unknown tag scan
    await act(async () => {
      scanCallback?.({
        success: true,
        tagId: 'NFC-UNKNOWN',
        isAppTag: false,
        readAt: new Date(),
      });
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan Again/i })).toBeInTheDocument();
    });
  });

  it('has continue button for unknown tags', async () => {
    let scanCallback: ((result: NfcReadResult) => void) | undefined;
    mockStartReading.mockImplementation((callback: (result: NfcReadResult) => void) => {
      scanCallback = callback;
      return Promise.resolve({ success: true });
    });

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} autoClose={false} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
    });

    await act(async () => {
      scanCallback?.({
        success: true,
        tagId: 'NFC-UNKNOWN',
        isAppTag: false,
        readAt: new Date(),
      });
    });

    await waitFor(() => {
      const continueButton = screen.getByRole('button', { name: /Continue/i });
      expect(continueButton).toBeInTheDocument();
    });
  });

  it('calls onScan with result when Continue is clicked', async () => {
    let scanCallback: ((result: NfcReadResult) => void) | undefined;
    mockStartReading.mockImplementation((callback: (result: NfcReadResult) => void) => {
      scanCallback = callback;
      return Promise.resolve({ success: true });
    });

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} autoClose={false} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
    });

    await act(async () => {
      scanCallback?.({
        success: true,
        tagId: 'NFC-UNKNOWN',
        isAppTag: false,
        readAt: new Date(),
      });
    });

    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    });

    expect(mockOnScan).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        tagId: 'NFC-UNKNOWN',
        isAppTag: false,
      })
    );
  });

  it('plays success sound on successful scan', async () => {
    let scanCallback: ((result: NfcReadResult) => void) | undefined;
    mockStartReading.mockImplementation((callback: (result: NfcReadResult) => void) => {
      scanCallback = callback;
      return Promise.resolve({ success: true });
    });

    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
    });

    await act(async () => {
      scanCallback?.({
        success: true,
        tagId: 'NFC-ABC123',
        isAppTag: true,
        containerId: 'container-1',
        readAt: new Date(),
      });
    });

    expect(window.AudioContext).toHaveBeenCalled();
    expect(mockOscillator.start).toHaveBeenCalled();
    expect(mockOscillator.stop).toHaveBeenCalled();
  });

  it('shows footer hint during scanning', async () => {
    render(<NfcScanner onScan={mockOnScan} onClose={mockOnClose} />);

    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    await waitFor(() => {
      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
    });

    expect(screen.getByText(/NFC read should complete within 1 second/)).toBeInTheDocument();
  });
});

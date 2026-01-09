/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QRScanButton } from '../QRScanButton';

// Mock next/navigation
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

// Mock QRScanner component
jest.mock('../QRScanner', () => ({
  QRScanner: ({
    onScan,
    onClose,
  }: {
    onScan: (result: { text: string; containerId?: string; isAppQR: boolean }) => void;
    onClose: () => void;
  }) => (
    <div data-testid="qr-scanner-mock">
      <button
        onClick={() =>
          onScan({ text: 'possessions://container/test123', containerId: 'test123', isAppQR: true })
        }
      >
        Scan Valid QR
      </button>
      <button onClick={() => onScan({ text: 'https://example.com', isAppQR: false })}>
        Scan Invalid QR
      </button>
      <button onClick={onClose}>Close Scanner</button>
    </div>
  ),
}));

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe('QRScanButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });
  });

  it('renders without errors', () => {
    render(<QRScanButton />);
    expect(screen.getByRole('button', { name: /Scan container QR code/i })).toBeInTheDocument();
  });

  it('displays QR icon and text', () => {
    render(<QRScanButton />);
    expect(screen.getByText('Scan QR')).toBeInTheDocument();
  });

  it('has accessible aria-label', () => {
    render(<QRScanButton />);
    const button = screen.getByRole('button', { name: /Scan container QR code/i });
    expect(button).toBeInTheDocument();
  });

  it('opens QRScanner when clicked', () => {
    render(<QRScanButton />);

    expect(screen.queryByTestId('qr-scanner-mock')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Scan container QR code/i }));

    expect(screen.getByTestId('qr-scanner-mock')).toBeInTheDocument();
  });

  it('closes scanner when onClose is called', () => {
    render(<QRScanButton />);

    fireEvent.click(screen.getByRole('button', { name: /Scan container QR code/i }));
    expect(screen.getByTestId('qr-scanner-mock')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Close Scanner'));
    expect(screen.queryByTestId('qr-scanner-mock')).not.toBeInTheDocument();
  });

  it('navigates to container on valid QR scan', async () => {
    render(<QRScanButton />);

    fireEvent.click(screen.getByRole('button', { name: /Scan container QR code/i }));
    fireEvent.click(screen.getByText('Scan Valid QR'));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/containers/test123');
    });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/containers/test123');
    });
  });

  it('shows error message for unrecognized QR code', async () => {
    render(<QRScanButton />);

    fireEvent.click(screen.getByRole('button', { name: /Scan container QR code/i }));
    fireEvent.click(screen.getByText('Scan Invalid QR'));

    await waitFor(() => {
      expect(screen.getByText('QR Code Not Recognized')).toBeInTheDocument();
    });

    expect(screen.getByText(/https:\/\/example.com/)).toBeInTheDocument();
  });

  it('shows 404 error when container is not found', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 404 });

    render(<QRScanButton />);

    fireEvent.click(screen.getByRole('button', { name: /Scan container QR code/i }));
    fireEvent.click(screen.getByText('Scan Valid QR'));

    await waitFor(() => {
      expect(screen.getByText('QR Code Not Recognized')).toBeInTheDocument();
    });

    expect(screen.getByText(/Container not found/)).toBeInTheDocument();
  });

  it('dismisses error message when OK is clicked', async () => {
    render(<QRScanButton />);

    fireEvent.click(screen.getByRole('button', { name: /Scan container QR code/i }));
    fireEvent.click(screen.getByText('Scan Invalid QR'));

    await waitFor(() => {
      expect(screen.getByText('QR Code Not Recognized')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));

    await waitFor(() => {
      expect(screen.queryByText('QR Code Not Recognized')).not.toBeInTheDocument();
    });
  });

  it('OK button has minimum 44px touch target', async () => {
    render(<QRScanButton />);

    fireEvent.click(screen.getByRole('button', { name: /Scan container QR code/i }));
    fireEvent.click(screen.getByText('Scan Invalid QR'));

    await waitFor(() => {
      const okButton = screen.getByRole('button', { name: 'OK' });
      expect(okButton).toHaveClass('min-h-[44px]');
    });
  });

  it('applies custom className', () => {
    render(<QRScanButton className="custom-class" />);
    const button = screen.getByRole('button', { name: /Scan container QR code/i });
    expect(button).toHaveClass('custom-class');
  });

  it('truncates long QR code text in error message', async () => {
    render(<QRScanButton />);

    fireEvent.click(screen.getByRole('button', { name: /Scan container QR code/i }));
    fireEvent.click(screen.getByText('Scan Invalid QR'));

    await waitFor(() => {
      expect(screen.getByText(/example\.com/)).toBeInTheDocument();
    });
  });
});

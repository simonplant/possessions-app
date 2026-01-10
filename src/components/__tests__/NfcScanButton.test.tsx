/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NfcScanButton } from '../NfcScanButton';

// Mock next/navigation
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

// Mock the getNfcScanner function
const mockIsAvailable = jest.fn();

jest.mock('@/services/nfc', () => ({
  getNfcScanner: () => ({
    isAvailable: mockIsAvailable,
  }),
}));

// Mock NfcScanner component
jest.mock('../NfcScanner', () => ({
  NfcScanner: ({
    onScan,
    onClose,
  }: {
    onScan: (result: { success: boolean; tagId?: string; containerId?: string; isAppTag: boolean; error?: string }) => void;
    onClose: () => void;
  }) => (
    <div data-testid="nfc-scanner-mock">
      <button
        onClick={() =>
          onScan({
            success: true,
            tagId: 'NFC-ABC123',
            containerId: 'container-123',
            isAppTag: true,
          })
        }
      >
        Scan Valid NFC
      </button>
      <button
        onClick={() =>
          onScan({
            success: true,
            tagId: 'NFC-UNKNOWN',
            isAppTag: false,
          })
        }
      >
        Scan Unknown NFC
      </button>
      <button
        onClick={() =>
          onScan({
            success: false,
            isAppTag: false,
            error: 'Read failed',
          })
        }
      >
        Scan Failed
      </button>
      <button onClick={onClose}>Close Scanner</button>
    </div>
  ),
}));

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe('NfcScanButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAvailable.mockResolvedValue(true);
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { id: 'container-123' } }),
    });
  });

  it('renders nothing while checking NFC availability', () => {
    // Return a pending promise
    mockIsAvailable.mockReturnValue(new Promise(() => {}));

    const { container } = render(<NfcScanButton />);
    expect(container.firstChild).toBeNull();
  });

  it('renders button when NFC is available', async () => {
    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });
  });

  it('shows Tap NFC text', async () => {
    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByText('Tap NFC')).toBeInTheDocument();
    });
  });

  it('shows disabled state when NFC is not available', async () => {
    mockIsAvailable.mockResolvedValue(false);

    render(<NfcScanButton showFallbackHint={true} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /NFC scanning not available/i })).toBeInTheDocument();
    });

    const button = screen.getByRole('button', { name: /NFC scanning not available/i });
    expect(button).toBeDisabled();
  });

  it('renders nothing when NFC unavailable and showFallbackHint is false', async () => {
    mockIsAvailable.mockResolvedValue(false);

    const { container } = render(<NfcScanButton showFallbackHint={false} />);

    await waitFor(() => {
      expect(container.querySelector('button')).toBeNull();
    });
  });

  it('has accessible aria-label', async () => {
    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });
  });

  it('opens NfcScanner when clicked', async () => {
    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });

    expect(screen.queryByTestId('nfc-scanner-mock')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Scan container NFC tag/i }));

    expect(screen.getByTestId('nfc-scanner-mock')).toBeInTheDocument();
  });

  it('closes scanner when onClose is called', async () => {
    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Scan container NFC tag/i }));
    expect(screen.getByTestId('nfc-scanner-mock')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Close Scanner'));
    expect(screen.queryByTestId('nfc-scanner-mock')).not.toBeInTheDocument();
  });

  it('navigates to container on valid NFC scan', async () => {
    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Scan container NFC tag/i }));
    fireEvent.click(screen.getByText('Scan Valid NFC'));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/nfc/lookup?tagId=NFC-ABC123');
    });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/containers/container-123');
    });
  });

  it('shows not linked message for unknown NFC tag', async () => {
    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Scan container NFC tag/i }));
    fireEvent.click(screen.getByText('Scan Unknown NFC'));

    await waitFor(() => {
      expect(screen.getByText('NFC Tag Not Linked')).toBeInTheDocument();
    });

    expect(screen.getByText(/not linked to a container/)).toBeInTheDocument();
  });

  it('shows 404 error when container not found', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 404 });

    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Scan container NFC tag/i }));
    fireEvent.click(screen.getByText('Scan Valid NFC'));

    await waitFor(() => {
      expect(screen.getByText('NFC Tag Not Linked')).toBeInTheDocument();
    });

    expect(screen.getByText(/Container not found/)).toBeInTheDocument();
  });

  it('shows error for failed read', async () => {
    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Scan container NFC tag/i }));
    fireEvent.click(screen.getByText('Scan Failed'));

    await waitFor(() => {
      expect(screen.getByText('NFC Tag Not Linked')).toBeInTheDocument();
    });

    expect(screen.getByText(/Failed to read NFC tag/)).toBeInTheDocument();
  });

  it('dismisses message when OK is clicked', async () => {
    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Scan container NFC tag/i }));
    fireEvent.click(screen.getByText('Scan Unknown NFC'));

    await waitFor(() => {
      expect(screen.getByText('NFC Tag Not Linked')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));

    await waitFor(() => {
      expect(screen.queryByText('NFC Tag Not Linked')).not.toBeInTheDocument();
    });
  });

  it('OK button has minimum 44px touch target', async () => {
    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Scan container NFC tag/i }));
    fireEvent.click(screen.getByText('Scan Unknown NFC'));

    await waitFor(() => {
      const okButton = screen.getByRole('button', { name: 'OK' });
      expect(okButton).toHaveClass('min-h-[44px]');
    });
  });

  it('applies custom className', async () => {
    render(<NfcScanButton className="custom-class" />);

    await waitFor(() => {
      const button = screen.getByRole('button', { name: /Scan container NFC tag/i });
      expect(button).toHaveClass('custom-class');
    });
  });

  it('applies variant prop', async () => {
    render(<NfcScanButton variant="default" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });
  });

  it('applies size prop', async () => {
    render(<NfcScanButton size="lg" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });
  });

  it('falls back to containerId from tag payload when lookup fails', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500 });

    render(<NfcScanButton />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan container NFC tag/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Scan container NFC tag/i }));
    fireEvent.click(screen.getByText('Scan Valid NFC'));

    await waitFor(() => {
      // Should fallback to using containerId from the tag
      expect(mockPush).toHaveBeenCalledWith('/containers/container-123');
    });
  });
});

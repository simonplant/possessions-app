/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NfcWriteButton } from '../NfcWriteButton';

// Type for the write callback
interface WriteResult {
  success: boolean;
  tagId?: string;
  containerId?: string;
  error?: string;
  writtenAt: Date;
}
type WriteCallback = (result: WriteResult) => void;

// Storage for captured callback
let lastCapturedCallback: WriteCallback | null = null;

// Mock getNfcScanner function
const mockIsAvailable = jest.fn();
const mockIsEnabled = jest.fn();
const mockStartWriteSession = jest.fn().mockImplementation(
  (_containerId: string, callback: WriteCallback) => {
    lastCapturedCallback = callback;
    return Promise.resolve({ success: true });
  }
);
const mockStopWriteSession = jest.fn();

jest.mock('@/services/nfc', () => ({
  getNfcScanner: () => ({
    isAvailable: mockIsAvailable,
    isEnabled: mockIsEnabled,
    startWriteSession: mockStartWriteSession,
    stopWriteSession: mockStopWriteSession,
  }),
}));

// Helper to invoke the captured callback
function invokeWriteCallback(result: WriteResult) {
  act(() => {
    if (lastCapturedCallback) {
      lastCapturedCallback(result);
    }
  });
}

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock AudioContext
const mockOscillator = {
  connect: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  frequency: { value: 0 },
  type: 'sine',
};
const mockGainNode = {
  connect: jest.fn(),
  gain: { value: 0 },
};
const mockAudioContext = {
  createOscillator: () => mockOscillator,
  createGain: () => mockGainNode,
  destination: {},
  currentTime: 0,
};
(global as unknown as { AudioContext: unknown }).AudioContext = jest.fn(() => mockAudioContext);

describe('NfcWriteButton', () => {
  const defaultProps = {
    containerId: 'container-123',
    containerName: 'Test Container',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    lastCapturedCallback = null;
    mockIsAvailable.mockResolvedValue(true);
    mockIsEnabled.mockResolvedValue(true);
    mockStartWriteSession.mockImplementation(
      (_containerId: string, callback: WriteCallback) => {
        lastCapturedCallback = callback;
        return Promise.resolve({ success: true });
      }
    );
    mockStopWriteSession.mockResolvedValue(undefined);
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { id: 'container-123', nfcTagId: 'NFC-WRITTEN' } }),
    });
  });

  it('renders nothing while checking NFC availability', () => {
    mockIsAvailable.mockReturnValue(new Promise(() => {}));

    const { container } = render(<NfcWriteButton {...defaultProps} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders button when NFC is available', async () => {
    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });
  });

  it('shows "Write NFC Tag" text when no tag linked', async () => {
    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('Write NFC Tag')).toBeInTheDocument();
    });
  });

  it('shows "Update NFC" text when tag is already linked', async () => {
    render(<NfcWriteButton {...defaultProps} currentNfcTagId="NFC-EXISTING" />);

    await waitFor(() => {
      expect(screen.getByText('Update NFC')).toBeInTheDocument();
    });
  });

  it('shows disabled state when NFC is not available', async () => {
    mockIsAvailable.mockResolvedValue(false);

    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /NFC writing not available/i })).toBeInTheDocument();
    });

    const button = screen.getByRole('button', { name: /NFC writing not available/i });
    expect(button).toBeDisabled();
  });

  it('opens dialog when button is clicked', async () => {
    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      // Look for the dialog title which is an h2
      expect(screen.getByRole('heading', { name: 'Write NFC Tag' })).toBeInTheDocument();
      expect(screen.getByText(/Link an NFC tag to "Test Container"/)).toBeInTheDocument();
    });
  });

  it('starts NFC write session when dialog opens', async () => {
    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(mockStartWriteSession).toHaveBeenCalledWith(
        'container-123',
        expect.any(Function),
        60000
      );
    });
  });

  it('shows writing state after starting', async () => {
    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(screen.getByText('Ready to Write')).toBeInTheDocument();
      expect(screen.getByText(/Hold your phone near an NFC tag/)).toBeInTheDocument();
    });
  });

  it('shows error when NFC is disabled', async () => {
    mockIsEnabled.mockResolvedValue(false);

    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(screen.getByText('Write Failed')).toBeInTheDocument();
      expect(screen.getByText(/NFC is disabled/)).toBeInTheDocument();
    });
  });

  it('shows error when startWriteSession fails', async () => {
    mockStartWriteSession.mockResolvedValue({ success: false, error: 'NFC session failed' });

    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(screen.getByText('Write Failed')).toBeInTheDocument();
      expect(screen.getByText('NFC session failed')).toBeInTheDocument();
    });
  });

  it('shows success when write completes and API call succeeds', async () => {
    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(mockStartWriteSession).toHaveBeenCalled();
    });

    // Simulate successful write
    invokeWriteCallback({
      success: true,
      tagId: 'NFC-TAG-123',
      containerId: 'container-123',
      writtenAt: new Date(),
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/nfc', expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          containerId: 'container-123',
          nfcTagId: 'NFC-TAG-123',
        }),
      }));
    });

    await waitFor(() => {
      expect(screen.getByText('NFC Tag Written!')).toBeInTheDocument();
    });
  });

  it('calls onWriteSuccess callback when write succeeds', async () => {
    const mockOnWriteSuccess = jest.fn();

    render(<NfcWriteButton {...defaultProps} onWriteSuccess={mockOnWriteSuccess} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(mockStartWriteSession).toHaveBeenCalled();
    });

    // Simulate successful write
    invokeWriteCallback({
      success: true,
      tagId: 'NFC-TAG-123',
      containerId: 'container-123',
      writtenAt: new Date(),
    });

    await waitFor(() => {
      expect(mockOnWriteSuccess).toHaveBeenCalledWith('NFC-TAG-123');
    });
  });

  it('shows error when write callback indicates failure', async () => {
    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(mockStartWriteSession).toHaveBeenCalled();
    });

    // Simulate failed write
    invokeWriteCallback({
      success: false,
      error: 'This NFC tag is write-protected',
      writtenAt: new Date(),
    });

    await waitFor(() => {
      expect(screen.getByText('Write Failed')).toBeInTheDocument();
      expect(screen.getByText('This NFC tag is write-protected')).toBeInTheDocument();
    });
  });

  it('shows error when API call fails after write', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ error: 'Database error' }),
    });

    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(mockStartWriteSession).toHaveBeenCalled();
    });

    // Simulate successful write
    invokeWriteCallback({
      success: true,
      tagId: 'NFC-TAG-123',
      containerId: 'container-123',
      writtenAt: new Date(),
    });

    await waitFor(() => {
      expect(screen.getByText('Write Failed')).toBeInTheDocument();
      expect(screen.getByText(/Tag was written successfully, but failed to save/)).toBeInTheDocument();
    });
  });

  it('stops write session when dialog is closed', async () => {
    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(screen.getByText('Ready to Write')).toBeInTheDocument();
    });

    // Click cancel button
    fireEvent.click(screen.getByText('Cancel'));

    await waitFor(() => {
      expect(mockStopWriteSession).toHaveBeenCalled();
    });
  });

  it('allows retry after failure', async () => {
    mockStartWriteSession.mockResolvedValueOnce({ success: false, error: 'First attempt failed' });
    mockStartWriteSession.mockResolvedValueOnce({ success: true });

    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(screen.getByText('Write Failed')).toBeInTheDocument();
    });

    // Click retry
    fireEvent.click(screen.getByText('Try Again'));

    await waitFor(() => {
      expect(mockStartWriteSession).toHaveBeenCalledTimes(2);
    });
  });

  it('closes dialog when Done is clicked after success', async () => {
    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    // Simulate successful write
    await waitFor(() => {
      expect(mockStartWriteSession).toHaveBeenCalled();
    });

    invokeWriteCallback({
      success: true,
      tagId: 'NFC-TAG-123',
      containerId: 'container-123',
      writtenAt: new Date(),
    });

    await waitFor(() => {
      expect(screen.getByText('NFC Tag Written!')).toBeInTheDocument();
    });

    // Click Done
    fireEvent.click(screen.getByText('Done'));

    await waitFor(() => {
      expect(screen.queryByText('NFC Tag Written!')).not.toBeInTheDocument();
    });
  });

  it('applies custom className', async () => {
    render(<NfcWriteButton {...defaultProps} className="custom-class" />);

    await waitFor(() => {
      const button = screen.getByRole('button', { name: /Write NFC tag for this container/i });
      expect(button).toHaveClass('custom-class');
    });
  });

  it('applies variant prop', async () => {
    render(<NfcWriteButton {...defaultProps} variant="default" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });
  });

  it('applies size prop', async () => {
    render(<NfcWriteButton {...defaultProps} size="lg" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });
  });

  it('buttons have minimum 44px touch target', async () => {
    mockStartWriteSession.mockResolvedValue({ success: false, error: 'Test error' });

    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(screen.getByText('Write Failed')).toBeInTheDocument();
    });

    const retryButton = screen.getByText('Try Again').closest('button');
    expect(retryButton).toHaveClass('min-h-[44px]');

    const cancelButton = screen.getByText('Cancel').closest('button');
    expect(cancelButton).toHaveClass('min-h-[44px]');
  });

  it('shows error when write succeeds but no tagId returned', async () => {
    render(<NfcWriteButton {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write NFC tag for this container/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Write NFC tag for this container/i }));

    await waitFor(() => {
      expect(mockStartWriteSession).toHaveBeenCalled();
    });

    // Simulate write success but missing tagId
    invokeWriteCallback({
      success: true,
      writtenAt: new Date(),
    });

    await waitFor(() => {
      expect(screen.getByText('Write Failed')).toBeInTheDocument();
      expect(screen.getByText(/Write succeeded but tag ID was not captured/)).toBeInTheDocument();
    });
  });
});

describe('NfcWriteResult interface', () => {
  it('should have correct shape for successful write', () => {
    const result = {
      success: true,
      tagId: 'NFC-ABC123',
      containerId: 'container-1',
      writtenAt: new Date(),
    };

    expect(result.success).toBe(true);
    expect(result.tagId).toBe('NFC-ABC123');
    expect(result.containerId).toBe('container-1');
    expect(result.writtenAt).toBeInstanceOf(Date);
  });

  it('should have correct shape for failed write', () => {
    const result = {
      success: false,
      error: 'Write-protected tag',
      writtenAt: new Date(),
    };

    expect(result.success).toBe(false);
    expect(result.error).toBe('Write-protected tag');
    expect(result.writtenAt).toBeInstanceOf(Date);
  });
});

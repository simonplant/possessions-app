/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { DepositWorkflowModal } from '../DepositWorkflowModal';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    refresh: jest.fn(),
  }),
}));

// Mock error-logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
}));

// Mock QRScanner
jest.mock('@/components/QRScanner', () => ({
  QRScanner: ({ onClose }: { onScan: (result: { isAppQR: boolean; containerId?: string; text: string }) => void; onClose: () => void }) => (
    <div data-testid="qr-scanner">
      <button onClick={onClose}>Close Scanner</button>
    </div>
  ),
}));

// Mock CameraCapture
jest.mock('@/components/CameraCapture', () => ({
  CameraCapture: ({ onCancel }: { onCapture: (data: string, file: File) => void; onCancel: () => void }) => (
    <div data-testid="camera-capture">
      <button onClick={onCancel}>Close Camera</button>
    </div>
  ),
}));

// Mock fetch
global.fetch = jest.fn();

describe('DepositWorkflowModal', () => {
  const defaultProps = {
    open: true,
    onOpenChange: jest.fn(),
    storageUnitId: 'storage-1',
    storageUnitName: 'My Storage Unit',
    zones: [
      { zoneId: 'zone-1', zoneName: 'Shelf A', zoneType: 'shelf' },
      { zoneId: 'zone-2', zoneName: 'Shelf B', zoneType: 'shelf' },
    ],
    onSuccess: jest.fn(),
  };

  const mockContainers = [
    { id: 'container-1', name: 'Box 1', type: 'box', currentLocationId: 'home-1' },
    { id: 'container-2', name: 'Box 2', type: 'box', currentLocationId: 'home-1' },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: mockContainers }),
    });
  });

  it('renders nothing when closed', () => {
    render(<DepositWorkflowModal {...defaultProps} open={false} />);
    expect(screen.queryByText('Deposit to Storage')).not.toBeInTheDocument();
  });

  it('renders dialog when open', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Deposit to Storage')).toBeInTheDocument();
    });
  });

  it('loads containers on open', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/containers');
    });
  });

  it('displays available containers', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
      expect(screen.getByText('Box 2')).toBeInTheDocument();
    });
  });

  it('shows empty state when no containers available', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [] }),
    });

    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('No containers available to deposit')).toBeInTheDocument();
    });
  });

  it('allows selecting containers', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Box 1'));
    await waitFor(() => {
      expect(screen.getByText('Selected (1):')).toBeInTheDocument();
    });
  });

  it('allows deselecting containers via remove button', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    // Select
    fireEvent.click(screen.getByText('Box 1'));
    await waitFor(() => {
      expect(screen.getByText('Selected (1):')).toBeInTheDocument();
    });

    // Deselect using the remove button
    const removeButton = screen.getByRole('button', { name: 'Remove Box 1' });
    fireEvent.click(removeButton);
    await waitFor(() => {
      expect(screen.queryByText('Selected (1):')).not.toBeInTheDocument();
    });
  });

  it('shows scan QR button', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Scan Container')).toBeInTheDocument();
    });
  });

  it('opens QR scanner when scan button clicked', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Scan Container')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Scan Container'));
    expect(screen.getByTestId('qr-scanner')).toBeInTheDocument();
  });

  it('disables Next button when no containers selected', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    const nextButton = screen.getByRole('button', { name: 'Next' });
    expect(nextButton).toBeDisabled();
  });

  it('enables Next button when containers selected', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Box 1'));
    await waitFor(() => {
      const nextButton = screen.getByRole('button', { name: 'Next' });
      expect(nextButton).not.toBeDisabled();
    });
  });

  it('progresses through workflow steps', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    // Step 1: Select containers
    fireEvent.click(screen.getByText('Box 1'));
    await waitFor(() => {
      expect(screen.getByText('Selected (1):')).toBeInTheDocument();
    });

    // Go to step 2
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(screen.getByText('Assign containers to zones')).toBeInTheDocument();
    });

    // Go to step 3
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(screen.getByText('Capture placement evidence')).toBeInTheDocument();
    });

    // Go to step 4
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    await waitFor(() => {
      expect(screen.getByText('Review and confirm deposit')).toBeInTheDocument();
    });
  });

  it('allows going back through steps', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    // Select and go to step 2
    fireEvent.click(screen.getByText('Box 1'));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(screen.getByText('Assign containers to zones')).toBeInTheDocument();
    });

    // Go back to step 1
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => {
      expect(screen.getByText('Select containers to deposit')).toBeInTheDocument();
    });
  });

  it('shows zone assignment options in step 2', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    // Select and go to step 2
    fireEvent.click(screen.getByText('Box 1'));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => {
      expect(screen.getByText('Shelf A (shelf)')).toBeInTheDocument();
      expect(screen.getByText('Shelf B (shelf)')).toBeInTheDocument();
    });
  });

  it('submits deposit request', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockContainers }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: { totalContainers: 1, totalItemsUpdated: 2 } }),
      });

    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    // Select container
    fireEvent.click(screen.getByText('Box 1'));

    // Navigate through steps
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(screen.getByText('Assign containers to zones')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(screen.getByText('Capture placement evidence')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    await waitFor(() => {
      expect(screen.getByText('Review and confirm deposit')).toBeInTheDocument();
    });

    // Submit
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Deposit' }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/storage-units/storage-1/deposit-batch',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        })
      );
    });
  });

  it('calls onSuccess after successful deposit', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockContainers }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: { totalContainers: 1, totalItemsUpdated: 2 } }),
      });

    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    // Select, navigate, and submit
    fireEvent.click(screen.getByText('Box 1'));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByText('Assign containers to zones')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByText('Capture placement evidence')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    await waitFor(() => expect(screen.getByText('Review and confirm deposit')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Deposit' }));

    await waitFor(() => {
      expect(defaultProps.onSuccess).toHaveBeenCalled();
    });
  });

  it('displays error message on deposit failure', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockContainers }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ error: 'Deposit failed' }),
      });

    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
    });

    // Select, navigate, and submit
    fireEvent.click(screen.getByText('Box 1'));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByText('Assign containers to zones')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByText('Capture placement evidence')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    await waitFor(() => expect(screen.getByText('Review and confirm deposit')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Deposit' }));

    await waitFor(() => {
      expect(screen.getByText('Deposit failed')).toBeInTheDocument();
    });
  });

  it('closes modal when cancel is clicked', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Deposit to Storage')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('shows step indicators', async () => {
    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.getByText('3')).toBeInTheDocument();
      expect(screen.getByText('4')).toBeInTheDocument();
    });
  });

  it('filters out containers already in storage unit', async () => {
    const containersWithOneInStorage = [
      { id: 'container-1', name: 'Box 1', type: 'box', currentLocationId: 'home-1' },
      { id: 'container-2', name: 'Box 2', type: 'box', currentLocationId: 'storage-1' }, // Already in storage
    ];

    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: containersWithOneInStorage }),
    });

    render(<DepositWorkflowModal {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Box 1')).toBeInTheDocument();
      expect(screen.queryByText('Box 2')).not.toBeInTheDocument();
    });
  });
});

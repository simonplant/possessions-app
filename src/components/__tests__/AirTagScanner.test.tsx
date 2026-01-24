/**
 * @jest-environment jsdom
 */

/**
 * AirTagScanner Component Tests
 *
 * HW-009: AirTag SDK integration - Apple tracker support
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AirTagScanner, AirTagIndicator, AirTagUnavailableMessage, FindMyAndroidNotice } from '../AirTagScanner';
import type { AirTagAvailability, DiscoveredAirTag, AirTagScanResult } from '@/services/airtag';

// Mock the useAirTag hook
const mockStartScan = jest.fn();
const mockOpenFindMy = jest.fn();
const mockClearDevices = jest.fn();
const mockClearError = jest.fn();

const mockAvailability: AirTagAvailability = {
  isAvailable: true,
  isIOS: true,
  hasBluetooth: true,
  canOpenFindMy: true,
  statusMessage: 'Full AirTag support with FindMy integration',
};

jest.mock('@/hooks/useAirTag', () => ({
  useAirTag: () => ({
    availability: mockAvailability,
    isReady: true,
    isScanning: false,
    error: null,
    discoveredAirTags: [],
    platformNotes: null,
    startScan: mockStartScan,
    openFindMy: mockOpenFindMy,
    clearDevices: mockClearDevices,
    clearError: mockClearError,
  }),
  useAirTagProximity: (proximity: string, _discoveredAt: Date | null) => ({
    proximityClass: proximity === 'near' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500',
    proximityLabel: proximity === 'near' ? 'Nearby' : 'Unknown',
    isStale: false,
  }),
  formatDeviceType: (type: string) => {
    const labels: Record<string, string> = {
      airtag: 'AirTag',
      airpods: 'AirPods',
      unknown: 'Apple Device',
    };
    return labels[type] || 'Apple Device';
  },
}));

describe('AirTagScanner', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without errors', () => {
    render(<AirTagScanner />);

    expect(screen.getByText('Find AirTags')).toBeInTheDocument();
  });

  it('shows scan button', () => {
    render(<AirTagScanner />);

    const scanButton = screen.getByRole('button', { name: /Start scanning for AirTags|Scan for AirTags/i });
    expect(scanButton).toBeInTheDocument();
  });

  it('has accessible scan button with minimum touch target', () => {
    render(<AirTagScanner />);

    const scanButton = screen.getByRole('button', { name: /Start scanning for AirTags|Scan for AirTags/i });
    expect(scanButton).toHaveClass('min-h-[44px]');
  });

  it('shows Open FindMy button when available', () => {
    render(<AirTagScanner />);

    const findMyButton = screen.getByRole('button', { name: /Open FindMy/i });
    expect(findMyButton).toBeInTheDocument();
  });

  it('calls startScan when scan button is clicked', async () => {
    mockStartScan.mockResolvedValue({
      success: true,
      devices: [],
      durationMs: 5000,
    } as AirTagScanResult);

    render(<AirTagScanner scanDuration={5000} />);

    const scanButton = screen.getByRole('button', { name: /Start scanning for AirTags|Scan for AirTags/i });
    fireEvent.click(scanButton);

    await waitFor(() => {
      expect(mockStartScan).toHaveBeenCalledWith({ duration: 5000, airTagsOnly: false });
    });
  });

  it('calls openFindMy when Open FindMy button is clicked', async () => {
    mockOpenFindMy.mockResolvedValue(true);

    render(<AirTagScanner />);

    const findMyButton = screen.getByRole('button', { name: /Open FindMy/i });
    fireEvent.click(findMyButton);

    await waitFor(() => {
      expect(mockOpenFindMy).toHaveBeenCalledWith('items');
    });
  });

  it('shows privacy note about FindMy location', () => {
    render(<AirTagScanner />);

    expect(
      screen.getByText(/AirTag locations are managed by Apple FindMy/i)
    ).toBeInTheDocument();
  });

  it('shows empty state message', () => {
    render(<AirTagScanner />);

    expect(
      screen.getByText(/No AirTags found/i)
    ).toBeInTheDocument();
  });

  it('hides device list when showDeviceList is false', () => {
    render(<AirTagScanner showDeviceList={false} />);

    // Should not show the empty state either
    expect(screen.queryByText(/No AirTags found/i)).not.toBeInTheDocument();
  });
});

describe('AirTagIndicator', () => {
  const mockDevice: DiscoveredAirTag = {
    deviceId: 'AA:BB:CC:DD:EE:FF',
    name: 'My AirTag',
    deviceType: 'airtag',
    rssi: -55,
    distanceMeters: 2,
    proximity: 'near',
    discoveredAt: new Date(),
  };

  it('renders device name', () => {
    render(<AirTagIndicator device={mockDevice} />);

    expect(screen.getByText('My AirTag')).toBeInTheDocument();
  });

  it('shows AirTag badge', () => {
    render(<AirTagIndicator device={mockDevice} />);

    expect(screen.getByText('AirTag')).toBeInTheDocument();
  });

  it('shows proximity label', () => {
    render(<AirTagIndicator device={mockDevice} />);

    expect(screen.getByText('Nearby')).toBeInTheDocument();
  });

  it('shows distance in full view', () => {
    render(<AirTagIndicator device={mockDevice} compact={false} />);

    expect(screen.getByText('~2m')).toBeInTheDocument();
  });

  it('renders compact view when compact prop is true', () => {
    render(<AirTagIndicator device={mockDevice} compact={true} />);

    // Compact view only shows badge with proximity
    const badges = screen.getAllByText(/Nearby/);
    expect(badges.length).toBeGreaterThan(0);
  });

  it('shows rescan button when onRescan provided', () => {
    const mockRescan = jest.fn();

    render(<AirTagIndicator device={mockDevice} onRescan={mockRescan} />);

    const rescanButton = screen.getByRole('button', { name: /Rescan/i });
    expect(rescanButton).toBeInTheDocument();
  });

  it('calls onRescan when rescan button clicked', () => {
    const mockRescan = jest.fn();

    render(<AirTagIndicator device={mockDevice} onRescan={mockRescan} />);

    const rescanButton = screen.getByRole('button', { name: /Rescan/i });
    fireEvent.click(rescanButton);

    expect(mockRescan).toHaveBeenCalled();
  });

  it('shows find button when canOpenFindMy is true', () => {
    const mockFind = jest.fn();

    render(
      <AirTagIndicator device={mockDevice} onFind={mockFind} canOpenFindMy={true} />
    );

    const findButton = screen.getByRole('button', { name: /Find in FindMy/i });
    expect(findButton).toBeInTheDocument();
  });

  it('calls onFind when find button clicked', () => {
    const mockFind = jest.fn();

    render(
      <AirTagIndicator device={mockDevice} onFind={mockFind} canOpenFindMy={true} />
    );

    const findButton = screen.getByRole('button', { name: /Find in FindMy/i });
    fireEvent.click(findButton);

    expect(mockFind).toHaveBeenCalled();
  });

  it('has accessible touch targets', () => {
    const mockRescan = jest.fn();
    const mockFind = jest.fn();

    render(
      <AirTagIndicator
        device={mockDevice}
        onRescan={mockRescan}
        onFind={mockFind}
        canOpenFindMy={true}
      />
    );

    const rescanButton = screen.getByRole('button', { name: /Rescan/i });
    const findButton = screen.getByRole('button', { name: /Find in FindMy/i });

    expect(rescanButton).toHaveClass('min-h-[44px]');
    expect(findButton).toHaveClass('min-h-[44px]');
  });
});

describe('AirTagUnavailableMessage', () => {
  it('renders unavailable message', () => {
    render(<AirTagUnavailableMessage />);

    expect(screen.getByText('AirTag Features Unavailable')).toBeInTheDocument();
  });

  it('shows guidance text', () => {
    render(<AirTagUnavailableMessage />);

    expect(
      screen.getByText(/This feature requires Bluetooth/i)
    ).toBeInTheDocument();
  });
});

describe('FindMyAndroidNotice', () => {
  it('renders Android notice', () => {
    render(<FindMyAndroidNotice />);

    expect(screen.getByText('AirTag Location on Android')).toBeInTheDocument();
  });

  it('explains FindMy limitations', () => {
    render(<FindMyAndroidNotice />);

    expect(
      screen.getByText(/precise location tracking requires Apple/i)
    ).toBeInTheDocument();
  });
});


/**
 * @jest-environment jsdom
 */

/**
 * Tests for useBluetoothTracker hook
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import {
  useBluetoothTracker,
  useProximityIndicator,
  formatDistance,
  formatSignalStrength,
} from '../useBluetoothTracker';

// Mock the bluetooth service module
const mockBleScanner = {
  getInstance: jest.fn(),
  isAvailable: jest.fn(),
  requestPermission: jest.fn(),
  scan: jest.fn(),
  stopScan: jest.fn(),
  getIsScanning: jest.fn(),
};

jest.mock('@/services/bluetooth', () => ({
  BleScanner: {
    getInstance: () => mockBleScanner,
  },
}));

describe('useBluetoothTracker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBleScanner.isAvailable.mockResolvedValue(false);
    mockBleScanner.getIsScanning.mockReturnValue(false);
  });

  it('should initialize with loading state', () => {
    const { result } = renderHook(() => useBluetoothTracker());

    expect(result.current.isReady).toBe(false);
    expect(result.current.isScanning).toBe(false);
    expect(result.current.discoveredDevices).toEqual([]);
  });

  it('should detect Bluetooth availability', async () => {
    mockBleScanner.isAvailable.mockResolvedValue(true);

    const { result } = renderHook(() => useBluetoothTracker());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.isAvailable).toBe(true);
  });

  it('should detect when Bluetooth is not available', async () => {
    mockBleScanner.isAvailable.mockResolvedValue(false);

    const { result } = renderHook(() => useBluetoothTracker());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.isAvailable).toBe(false);
  });

  it('should start and complete a scan', async () => {
    mockBleScanner.isAvailable.mockResolvedValue(true);
    mockBleScanner.scan.mockResolvedValue({
      success: true,
      devices: [
        {
          deviceId: 'AA:BB:CC:DD:EE:FF',
          name: 'Test Device',
          rssi: -60,
          distanceMeters: 2,
          proximity: 'near',
          discoveredAt: new Date(),
        },
      ],
      durationMs: 5000,
      matchedTrackers: [],
    });

    const { result } = renderHook(() => useBluetoothTracker());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    await act(async () => {
      await result.current.startScan();
    });

    expect(result.current.discoveredDevices).toHaveLength(1);
    expect(result.current.discoveredDevices[0].deviceId).toBe('AA:BB:CC:DD:EE:FF');
    expect(result.current.error).toBeNull();
  });

  it('should handle scan errors', async () => {
    mockBleScanner.isAvailable.mockResolvedValue(true);
    mockBleScanner.scan.mockResolvedValue({
      success: false,
      error: 'Bluetooth permission denied',
      devices: [],
      durationMs: 0,
      matchedTrackers: [],
    });

    const { result } = renderHook(() => useBluetoothTracker());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    await act(async () => {
      await result.current.startScan();
    });

    expect(result.current.error).toBe('Bluetooth permission denied');
    expect(result.current.hasPermission).toBe(false);
  });

  it('should stop scan on request', async () => {
    mockBleScanner.isAvailable.mockResolvedValue(true);
    mockBleScanner.stopScan.mockResolvedValue(undefined);

    const { result } = renderHook(() => useBluetoothTracker());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    await act(async () => {
      await result.current.stopScan();
    });

    expect(mockBleScanner.stopScan).toHaveBeenCalled();
    expect(result.current.isScanning).toBe(false);
  });

  it('should request permission', async () => {
    mockBleScanner.isAvailable.mockResolvedValue(true);
    mockBleScanner.requestPermission.mockResolvedValue(true);

    const { result } = renderHook(() => useBluetoothTracker());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    let granted: boolean = false;
    await act(async () => {
      granted = await result.current.requestPermission();
    });

    expect(granted).toBe(true);
    expect(result.current.hasPermission).toBe(true);
  });

  it('should handle permission denial', async () => {
    mockBleScanner.isAvailable.mockResolvedValue(true);
    mockBleScanner.requestPermission.mockResolvedValue(false);

    const { result } = renderHook(() => useBluetoothTracker());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    let granted: boolean = true;
    await act(async () => {
      granted = await result.current.requestPermission();
    });

    expect(granted).toBe(false);
    expect(result.current.hasPermission).toBe(false);
    expect(result.current.error).toBe('Bluetooth permission denied');
  });

  it('should clear devices on request', async () => {
    mockBleScanner.isAvailable.mockResolvedValue(true);
    mockBleScanner.scan.mockResolvedValue({
      success: true,
      devices: [{ deviceId: 'test', name: 'Test', rssi: -50, distanceMeters: 1, proximity: 'immediate', discoveredAt: new Date() }],
      durationMs: 1000,
      matchedTrackers: [],
    });

    const { result } = renderHook(() => useBluetoothTracker());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    await act(async () => {
      await result.current.startScan();
    });

    expect(result.current.discoveredDevices).toHaveLength(1);

    act(() => {
      result.current.clearDevices();
    });

    expect(result.current.discoveredDevices).toHaveLength(0);
  });

  it('should clear error on request', async () => {
    mockBleScanner.isAvailable.mockResolvedValue(true);
    mockBleScanner.scan.mockResolvedValue({
      success: false,
      error: 'Test error',
      devices: [],
      durationMs: 0,
      matchedTrackers: [],
    });

    const { result } = renderHook(() => useBluetoothTracker());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    await act(async () => {
      await result.current.startScan();
    });

    expect(result.current.error).toBe('Test error');

    act(() => {
      result.current.clearError();
    });

    expect(result.current.error).toBeNull();
  });

  it('should handle module import errors gracefully', async () => {
    // Simulate module not available
    jest.resetModules();
    jest.doMock('@/services/bluetooth', () => {
      throw new Error('Module not found');
    });

    const { result } = renderHook(() => useBluetoothTracker());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.isAvailable).toBe(false);
  });
});

describe('useProximityIndicator', () => {
  it('should return correct classes for immediate proximity', () => {
    const result = useProximityIndicator('immediate', new Date());

    expect(result.proximityClass).toContain('green');
    expect(result.proximityLabel).toBe('Very close');
    expect(result.isStale).toBe(false);
  });

  it('should return correct classes for near proximity', () => {
    const result = useProximityIndicator('near', new Date());

    expect(result.proximityClass).toContain('blue');
    expect(result.proximityLabel).toBe('Nearby');
  });

  it('should return correct classes for medium proximity', () => {
    const result = useProximityIndicator('medium', new Date());

    expect(result.proximityClass).toContain('yellow');
    expect(result.proximityLabel).toBe('In range');
  });

  it('should return correct classes for far proximity', () => {
    const result = useProximityIndicator('far', new Date());

    expect(result.proximityClass).toContain('orange');
    expect(result.proximityLabel).toBe('Far away');
  });

  it('should return correct classes for unknown proximity', () => {
    const result = useProximityIndicator('unknown', new Date());

    expect(result.proximityClass).toContain('gray');
    expect(result.proximityLabel).toBe('Unknown');
  });

  it('should detect stale data (>5 minutes old)', () => {
    const sixMinutesAgo = new Date(Date.now() - 6 * 60 * 1000);
    const result = useProximityIndicator('immediate', sixMinutesAgo);

    expect(result.isStale).toBe(true);
    expect(result.proximityLabel).toBe('Not detected');
  });

  it('should detect null lastSeenAt as stale', () => {
    const result = useProximityIndicator('immediate', null);

    expect(result.isStale).toBe(true);
    expect(result.proximityLabel).toBe('Not detected');
  });

  it('should add pulse class for close, active trackers', () => {
    const result = useProximityIndicator('immediate', new Date());
    expect(result.pulseClass).toContain('animate-pulse');

    const result2 = useProximityIndicator('near', new Date());
    expect(result2.pulseClass).toContain('animate-pulse');

    const result3 = useProximityIndicator('far', new Date());
    expect(result3.pulseClass).toBe('');
  });
});

describe('formatDistance', () => {
  it('should return Unknown for null', () => {
    expect(formatDistance(null)).toBe('Unknown');
  });

  it('should return < 1m for small distances', () => {
    expect(formatDistance(0)).toBe('< 1m');
    expect(formatDistance(0.5)).toBe('< 1m');
    expect(formatDistance(0.9)).toBe('< 1m');
  });

  it('should return rounded distance for moderate distances', () => {
    expect(formatDistance(3)).toBe('~3m');
    expect(formatDistance(5.4)).toBe('~5m');
    expect(formatDistance(9.9)).toBe('~10m');
  });

  it('should add away suffix for larger distances', () => {
    expect(formatDistance(15)).toBe('~15m away');
    expect(formatDistance(25)).toBe('~25m away');
  });
});

describe('formatSignalStrength', () => {
  it('should return No signal for null', () => {
    expect(formatSignalStrength(null)).toBe('No signal');
  });

  it('should return Excellent for strong signal', () => {
    expect(formatSignalStrength(-40)).toBe('Excellent');
    expect(formatSignalStrength(-54)).toBe('Excellent');
  });

  it('should return Good for good signal', () => {
    expect(formatSignalStrength(-56)).toBe('Good');
    expect(formatSignalStrength(-69)).toBe('Good');
  });

  it('should return Fair for moderate signal', () => {
    expect(formatSignalStrength(-71)).toBe('Fair');
    expect(formatSignalStrength(-84)).toBe('Fair');
  });

  it('should return Weak for poor signal', () => {
    expect(formatSignalStrength(-86)).toBe('Weak');
    expect(formatSignalStrength(-100)).toBe('Weak');
  });
});

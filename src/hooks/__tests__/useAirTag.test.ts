/**
 * @jest-environment jsdom
 */

/**
 * useAirTag Hook Tests
 *
 * HW-009: AirTag SDK integration - Apple tracker support
 */

import { renderHook, waitFor, act } from '@testing-library/react';
import {
  useAirTag,
  useAirTagProximity,
  formatDeviceType,
} from '../useAirTag';
import type { AirTagAvailability, AirTagScanResult } from '@/services/airtag';

// Mock the AirTagService
const mockInitialize = jest.fn();
const mockCheckAvailability = jest.fn();
const mockScanForAirTags = jest.fn();
const mockOpenFindMyApp = jest.fn();

jest.mock('@/services/airtag', () => ({
  getAirTagService: () => ({
    initialize: mockInitialize,
    checkAvailability: mockCheckAvailability,
    scanForAirTags: mockScanForAirTags,
    openFindMyApp: mockOpenFindMyApp,
  }),
}));

describe('useAirTag', () => {
  const mockAvailability: AirTagAvailability = {
    isAvailable: true,
    isIOS: true,
    hasBluetooth: true,
    canOpenFindMy: true,
    statusMessage: 'Full AirTag support',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockInitialize.mockResolvedValue(undefined);
    mockCheckAvailability.mockResolvedValue(mockAvailability);
  });

  describe('initialization', () => {
    it('initializes the service on mount', async () => {
      renderHook(() => useAirTag());

      await waitFor(() => {
        expect(mockInitialize).toHaveBeenCalled();
      });
    });

    it('checks availability on mount', async () => {
      renderHook(() => useAirTag());

      await waitFor(() => {
        expect(mockCheckAvailability).toHaveBeenCalled();
      });
    });

    it('sets isReady to true after initialization', async () => {
      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
      });
    });

    it('sets availability after check', async () => {
      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.availability).toEqual(mockAvailability);
      });
    });

    it('handles initialization error gracefully', async () => {
      mockInitialize.mockRejectedValue(new Error('Init failed'));

      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
        expect(result.current.availability?.isAvailable).toBe(false);
      });
    });
  });

  describe('startScan', () => {
    it('calls scanForAirTags with options', async () => {
      const mockResult: AirTagScanResult = {
        success: true,
        devices: [],
        durationMs: 5000,
      };
      mockScanForAirTags.mockResolvedValue(mockResult);

      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
      });

      await act(async () => {
        await result.current.startScan({ duration: 5000 });
      });

      expect(mockScanForAirTags).toHaveBeenCalledWith({ duration: 5000 });
    });

    it('sets isScanning to true during scan', async () => {
      let resolvePromise: (value: AirTagScanResult) => void;
      const scanPromise = new Promise<AirTagScanResult>((resolve) => {
        resolvePromise = resolve;
      });
      mockScanForAirTags.mockReturnValue(scanPromise);

      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
      });

      act(() => {
        result.current.startScan();
      });

      expect(result.current.isScanning).toBe(true);

      await act(async () => {
        resolvePromise!({
          success: true,
          devices: [],
          durationMs: 1000,
        });
      });

      await waitFor(() => {
        expect(result.current.isScanning).toBe(false);
      });
    });

    it('updates discoveredAirTags on successful scan', async () => {
      const mockDevice = {
        deviceId: 'AA:BB:CC:DD:EE:FF',
        name: 'AirTag',
        deviceType: 'airtag' as const,
        rssi: -55,
        distanceMeters: 2,
        proximity: 'near' as const,
        discoveredAt: new Date(),
      };

      mockScanForAirTags.mockResolvedValue({
        success: true,
        devices: [mockDevice],
        durationMs: 5000,
        platformNotes: 'Test notes',
      });

      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
      });

      await act(async () => {
        await result.current.startScan();
      });

      expect(result.current.discoveredAirTags).toHaveLength(1);
      expect(result.current.discoveredAirTags[0].deviceId).toBe('AA:BB:CC:DD:EE:FF');
      expect(result.current.platformNotes).toBe('Test notes');
    });

    it('sets error on failed scan', async () => {
      mockScanForAirTags.mockResolvedValue({
        success: false,
        error: 'Bluetooth permission denied',
        devices: [],
        durationMs: 0,
      });

      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
      });

      await act(async () => {
        await result.current.startScan();
      });

      expect(result.current.error).toBe('Bluetooth permission denied');
    });

    it('returns error result when service not initialized', async () => {
      // Simulate service not being ready
      mockInitialize.mockRejectedValue(new Error('Not available'));

      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
      });

      const scanResult = await act(async () => {
        return result.current.startScan();
      });

      expect(scanResult.success).toBe(false);
    });
  });

  describe('openFindMy', () => {
    it('calls openFindMyApp with action', async () => {
      mockOpenFindMyApp.mockResolvedValue(true);

      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
      });

      await act(async () => {
        await result.current.openFindMy('items');
      });

      expect(mockOpenFindMyApp).toHaveBeenCalledWith('items');
    });

    it('defaults to items action', async () => {
      mockOpenFindMyApp.mockResolvedValue(true);

      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
      });

      await act(async () => {
        await result.current.openFindMy();
      });

      expect(mockOpenFindMyApp).toHaveBeenCalledWith('items');
    });

    it('sets error when FindMy unavailable', async () => {
      mockCheckAvailability.mockResolvedValue({
        ...mockAvailability,
        canOpenFindMy: false,
      });
      mockOpenFindMyApp.mockResolvedValue(false);

      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
      });

      await act(async () => {
        await result.current.openFindMy('items');
      });

      expect(result.current.error).toContain('iOS');
    });
  });

  describe('clearDevices', () => {
    it('clears discovered devices', async () => {
      mockScanForAirTags.mockResolvedValue({
        success: true,
        devices: [
          {
            deviceId: 'test',
            name: 'AirTag',
            deviceType: 'airtag',
            rssi: -55,
            distanceMeters: 2,
            proximity: 'near',
            discoveredAt: new Date(),
          },
        ],
        durationMs: 5000,
      });

      const { result } = renderHook(() => useAirTag());

      await waitFor(() => {
        expect(result.current.isReady).toBe(true);
      });

      await act(async () => {
        await result.current.startScan();
      });

      expect(result.current.discoveredAirTags).toHaveLength(1);

      act(() => {
        result.current.clearDevices();
      });

      expect(result.current.discoveredAirTags).toHaveLength(0);
      expect(result.current.platformNotes).toBeNull();
    });
  });

  describe('clearError', () => {
    it('clears error message', async () => {
      mockScanForAirTags.mockResolvedValue({
        success: false,
        error: 'Test error',
        devices: [],
        durationMs: 0,
      });

      const { result } = renderHook(() => useAirTag());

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
  });
});

describe('useAirTagProximity', () => {
  it('returns green class for immediate proximity', () => {
    const { result } = renderHook(() =>
      useAirTagProximity('immediate', new Date())
    );

    expect(result.current.proximityClass).toContain('green');
    expect(result.current.proximityLabel).toBe('Very close');
    expect(result.current.isStale).toBe(false);
  });

  it('returns blue class for near proximity', () => {
    const { result } = renderHook(() =>
      useAirTagProximity('near', new Date())
    );

    expect(result.current.proximityClass).toContain('blue');
    expect(result.current.proximityLabel).toBe('Nearby');
  });

  it('returns yellow class for medium proximity', () => {
    const { result } = renderHook(() =>
      useAirTagProximity('medium', new Date())
    );

    expect(result.current.proximityClass).toContain('yellow');
    expect(result.current.proximityLabel).toBe('In range');
  });

  it('returns orange class for far proximity', () => {
    const { result } = renderHook(() =>
      useAirTagProximity('far', new Date())
    );

    expect(result.current.proximityClass).toContain('orange');
    expect(result.current.proximityLabel).toBe('Far away');
  });

  it('returns gray class for unknown proximity', () => {
    const { result } = renderHook(() =>
      useAirTagProximity('unknown', new Date())
    );

    expect(result.current.proximityClass).toContain('gray');
    expect(result.current.proximityLabel).toBe('Unknown');
  });

  it('marks as stale when discoveredAt is null', () => {
    const { result } = renderHook(() =>
      useAirTagProximity('near', null)
    );

    expect(result.current.isStale).toBe(true);
    expect(result.current.proximityLabel).toBe('Not detected');
  });

  it('marks as stale when discoveredAt is older than 5 minutes', () => {
    const staleDate = new Date(Date.now() - 6 * 60 * 1000);

    const { result } = renderHook(() =>
      useAirTagProximity('near', staleDate)
    );

    expect(result.current.isStale).toBe(true);
    expect(result.current.proximityClass).toContain('gray');
    expect(result.current.proximityLabel).toBe('Not detected');
  });

  it('marks as fresh when discoveredAt is within 5 minutes', () => {
    const freshDate = new Date(Date.now() - 2 * 60 * 1000);

    const { result } = renderHook(() =>
      useAirTagProximity('near', freshDate)
    );

    expect(result.current.isStale).toBe(false);
    expect(result.current.proximityLabel).toBe('Nearby');
  });
});

describe('formatDeviceType', () => {
  it('formats airtag correctly', () => {
    expect(formatDeviceType('airtag')).toBe('AirTag');
  });

  it('formats airpods correctly', () => {
    expect(formatDeviceType('airpods')).toBe('AirPods');
  });

  it('formats airpods_pro correctly', () => {
    expect(formatDeviceType('airpods_pro')).toBe('AirPods Pro');
  });

  it('formats airpods_max correctly', () => {
    expect(formatDeviceType('airpods_max')).toBe('AirPods Max');
  });

  it('formats apple_watch correctly', () => {
    expect(formatDeviceType('apple_watch')).toBe('Apple Watch');
  });

  it('formats macbook correctly', () => {
    expect(formatDeviceType('macbook')).toBe('MacBook');
  });

  it('formats iphone correctly', () => {
    expect(formatDeviceType('iphone')).toBe('iPhone');
  });

  it('formats ipad correctly', () => {
    expect(formatDeviceType('ipad')).toBe('iPad');
  });

  it('formats unknown correctly', () => {
    expect(formatDeviceType('unknown')).toBe('Apple Device');
  });

  it('handles unrecognized types', () => {
    // @ts-expect-error - testing invalid input
    expect(formatDeviceType('invalid')).toBe('Apple Device');
  });
});

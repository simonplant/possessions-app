/**
 * Hook for Bluetooth tracker functionality
 *
 * Provides React components with access to BLE scanning and tracker management
 * with graceful degradation for unsupported platforms.
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  BleDevice,
  BleScanResult,
  BleScanOptions,
} from '@/services/bluetooth';
import type { ProximityCategory } from '@/db/schema/trackers';

/**
 * Bluetooth tracker hook state
 */
export interface UseBluetoothTrackerState {
  /** Whether Bluetooth is available on this device */
  isAvailable: boolean;
  /** Whether Bluetooth permission has been granted */
  hasPermission: boolean;
  /** Whether a scan is currently in progress */
  isScanning: boolean;
  /** Whether the hook has finished initializing */
  isReady: boolean;
  /** Error message from last operation */
  error: string | null;
  /** Devices discovered in most recent scan */
  discoveredDevices: BleDevice[];
  /** Start a BLE scan */
  startScan: (options?: BleScanOptions) => Promise<BleScanResult>;
  /** Stop any ongoing scan */
  stopScan: () => Promise<void>;
  /** Request Bluetooth permission */
  requestPermission: () => Promise<boolean>;
  /** Clear discovered devices */
  clearDevices: () => void;
  /** Clear error */
  clearError: () => void;
}

/**
 * Hook for Bluetooth tracker operations
 *
 * @example
 * ```tsx
 * function TrackerScanner() {
 *   const {
 *     isAvailable,
 *     isScanning,
 *     discoveredDevices,
 *     startScan,
 *     error
 *   } = useBluetoothTracker();
 *
 *   if (!isAvailable) {
 *     return <p>Bluetooth not available on this device</p>;
 *   }
 *
 *   return (
 *     <div>
 *       <Button onClick={() => startScan()} disabled={isScanning}>
 *         {isScanning ? 'Scanning...' : 'Find Trackers'}
 *       </Button>
 *       {discoveredDevices.map(device => (
 *         <TrackerCard key={device.deviceId} device={device} />
 *       ))}
 *     </div>
 *   );
 * }
 * ```
 */
export function useBluetoothTracker(): UseBluetoothTrackerState {
  const [isAvailable, setIsAvailable] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discoveredDevices, setDiscoveredDevices] = useState<BleDevice[]>([]);

  const scannerRef = useRef<BleScanner | null>(null);

  // Initialize on mount
  useEffect(() => {
    async function initialize() {
      try {
        // Dynamic import to handle SSR and missing plugin gracefully
        const { BleScanner } = await import('@/services/bluetooth');
        const scanner = BleScanner.getInstance();
        scannerRef.current = scanner;

        const available = await scanner.isAvailable();
        setIsAvailable(available);

        if (available) {
          // Check if we already have permission by trying a quick scan check
          setHasPermission(true); // Will be updated if permission denied during scan
        }
      } catch (err) {
        // Bluetooth not available
        console.debug('[useBluetoothTracker] BLE not available:', err);
        setIsAvailable(false);
      }

      setIsReady(true);
    }

    initialize();

    // Cleanup on unmount
    return () => {
      if (scannerRef.current?.getIsScanning()) {
        scannerRef.current.stopScan();
      }
    };
  }, []);

  const startScan = useCallback(async (options?: BleScanOptions): Promise<BleScanResult> => {
    if (!scannerRef.current) {
      const result: BleScanResult = {
        success: false,
        error: 'Bluetooth scanner not initialized',
        devices: [],
        durationMs: 0,
        matchedTrackers: [],
      };
      setError(result.error || null);
      return result;
    }

    setError(null);
    setIsScanning(true);

    try {
      const result = await scannerRef.current.scan(options);

      if (result.success) {
        setDiscoveredDevices(result.devices);
        setHasPermission(true);
      } else {
        setError(result.error || 'Scan failed');

        // Check if it was a permission error
        if (result.error?.toLowerCase().includes('permission')) {
          setHasPermission(false);
        }
      }

      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error during scan';
      setError(message);

      return {
        success: false,
        error: message,
        devices: [],
        durationMs: 0,
        matchedTrackers: [],
      };
    } finally {
      setIsScanning(false);
    }
  }, []);

  const stopScan = useCallback(async (): Promise<void> => {
    if (scannerRef.current) {
      await scannerRef.current.stopScan();
    }
    setIsScanning(false);
  }, []);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (!scannerRef.current) {
      setError('Bluetooth scanner not initialized');
      return false;
    }

    try {
      const granted = await scannerRef.current.requestPermission();
      setHasPermission(granted);
      if (!granted) {
        setError('Bluetooth permission denied');
      } else {
        setError(null);
      }
      return granted;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Permission request failed';
      setError(message);
      setHasPermission(false);
      return false;
    }
  }, []);

  const clearDevices = useCallback(() => {
    setDiscoveredDevices([]);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    isAvailable,
    hasPermission,
    isScanning,
    isReady,
    error,
    discoveredDevices,
    startScan,
    stopScan,
    requestPermission,
    clearDevices,
    clearError,
  };
}

/**
 * Type import for BleScanner instance
 * Note: getInstance() is a static method on the class, not on instances
 */
type BleScanner = {
  isAvailable(): Promise<boolean>;
  requestPermission(): Promise<boolean>;
  scan(options?: BleScanOptions): Promise<BleScanResult>;
  stopScan(): Promise<void>;
  getIsScanning(): boolean;
};

/**
 * Hook for proximity indicator animation
 * Returns CSS class and label for current proximity
 */
export function useProximityIndicator(
  proximity: ProximityCategory,
  lastSeenAt: Date | null
): {
  proximityClass: string;
  proximityLabel: string;
  isStale: boolean;
  pulseClass: string;
} {
  // Check if tracker data is stale (not seen in last 5 minutes)
  const isStale =
    !lastSeenAt || Date.now() - lastSeenAt.getTime() > 5 * 60 * 1000;

  const proximityClass = isStale
    ? 'bg-gray-100 text-gray-500'
    : proximity === 'immediate'
      ? 'bg-green-100 text-green-700'
      : proximity === 'near'
        ? 'bg-blue-100 text-blue-700'
        : proximity === 'medium'
          ? 'bg-yellow-100 text-yellow-700'
          : proximity === 'far'
            ? 'bg-orange-100 text-orange-700'
            : 'bg-gray-100 text-gray-500';

  const proximityLabel = isStale
    ? 'Not detected'
    : proximity === 'immediate'
      ? 'Very close'
      : proximity === 'near'
        ? 'Nearby'
        : proximity === 'medium'
          ? 'In range'
          : proximity === 'far'
            ? 'Far away'
            : 'Unknown';

  // Pulse animation for actively detected trackers
  const pulseClass =
    !isStale && (proximity === 'immediate' || proximity === 'near')
      ? 'animate-pulse'
      : '';

  return {
    proximityClass,
    proximityLabel,
    isStale,
    pulseClass,
  };
}

/**
 * Get human-readable distance string
 */
export function formatDistance(meters: number | null): string {
  if (meters === null) return 'Unknown';
  if (meters < 1) return '< 1m';
  if (meters < 10) return `~${Math.round(meters)}m`;
  return `~${Math.round(meters)}m away`;
}

/**
 * Get signal strength description
 */
export function formatSignalStrength(rssi: number | null): string {
  if (rssi === null) return 'No signal';
  if (rssi >= -55) return 'Excellent';
  if (rssi >= -70) return 'Good';
  if (rssi >= -85) return 'Fair';
  return 'Weak';
}

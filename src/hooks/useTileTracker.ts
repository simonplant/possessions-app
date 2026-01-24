/**
 * Hook for Tile tracker functionality
 *
 * Provides React components with access to Tile scanning, account linking,
 * and device actions with graceful degradation for unsupported platforms.
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  DiscoveredTileDevice,
  TileScanOptions,
  TileScanResult,
} from '@/services/tile/scanner';
import type { ProximityCategory } from '@/db/schema/trackers';
import type { TileAccountStatus, TileRingResult } from '@/services/tile';

/**
 * Tile tracker hook state
 */
export interface UseTileTrackerState {
  /** Whether Bluetooth is available */
  isAvailable: boolean;
  /** Whether Bluetooth permission has been granted */
  hasPermission: boolean;
  /** Whether a scan is in progress */
  isScanning: boolean;
  /** Whether the hook has initialized */
  isReady: boolean;
  /** Current error message */
  error: string | null;
  /** Discovered Tile devices from scan */
  discoveredDevices: DiscoveredTileDevice[];
  /** Start a Tile scan */
  startScan: (options?: TileScanOptions) => Promise<TileScanResult>;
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
 * Hook for Tile scanning operations
 *
 * @example
 * ```tsx
 * function TileScanner() {
 *   const {
 *     isAvailable,
 *     isScanning,
 *     discoveredDevices,
 *     startScan,
 *     error
 *   } = useTileTracker();
 *
 *   if (!isAvailable) {
 *     return <p>Bluetooth not available</p>;
 *   }
 *
 *   return (
 *     <div>
 *       <Button onClick={() => startScan()} disabled={isScanning}>
 *         {isScanning ? 'Scanning...' : 'Find Tile Trackers'}
 *       </Button>
 *       {discoveredDevices.map(device => (
 *         <TileDeviceCard key={device.bleDeviceId} device={device} />
 *       ))}
 *     </div>
 *   );
 * }
 * ```
 */
export function useTileTracker(): UseTileTrackerState {
  const [isAvailable, setIsAvailable] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discoveredDevices, setDiscoveredDevices] = useState<DiscoveredTileDevice[]>([]);

  const scannerRef = useRef<TileScannerInstance | null>(null);

  // Initialize on mount
  useEffect(() => {
    async function initialize() {
      try {
        const { TileScanner } = await import('@/services/tile/scanner');
        const scanner = TileScanner.getInstance();
        scannerRef.current = scanner;

        const available = await scanner.isAvailable();
        setIsAvailable(available);

        if (available) {
          setHasPermission(true);
        }
      } catch {
        setIsAvailable(false);
      }

      setIsReady(true);
    }

    initialize();

    return () => {
      if (scannerRef.current?.getIsScanning()) {
        scannerRef.current.stopScan();
      }
    };
  }, []);

  const startScan = useCallback(async (options?: TileScanOptions): Promise<TileScanResult> => {
    if (!scannerRef.current) {
      const result: TileScanResult = {
        success: false,
        error: 'Tile scanner not initialized',
        devices: [],
        durationMs: 0,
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
      setError('Tile scanner not initialized');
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
 * TileScanner instance type
 */
type TileScannerInstance = {
  isAvailable(): Promise<boolean>;
  requestPermission(): Promise<boolean>;
  scan(options?: TileScanOptions): Promise<TileScanResult>;
  stopScan(): Promise<void>;
  getIsScanning(): boolean;
};

/**
 * Hook state for Tile account management
 */
export interface UseTileAccountState {
  /** Account linking status */
  status: TileAccountStatus | null;
  /** Whether loading account status */
  isLoading: boolean;
  /** Error message */
  error: string | null;
  /** Refresh account status */
  refresh: () => Promise<void>;
  /** Start OAuth flow */
  startOAuth: () => void;
  /** Unlink account */
  unlinkAccount: () => Promise<boolean>;
}

/**
 * Hook for Tile account management
 *
 * @example
 * ```tsx
 * function TileAccountCard() {
 *   const { status, isLoading, startOAuth, unlinkAccount } = useTileAccount();
 *
 *   if (isLoading) return <Skeleton />;
 *
 *   if (!status?.isLinked) {
 *     return <Button onClick={startOAuth}>Link Tile Account</Button>;
 *   }
 *
 *   return (
 *     <div>
 *       <p>Linked: {status.email}</p>
 *       <p>Devices: {status.deviceCount}</p>
 *       <Button onClick={unlinkAccount}>Unlink</Button>
 *     </div>
 *   );
 * }
 * ```
 */
export function useTileAccount(): UseTileAccountState {
  const [status, setStatus] = useState<TileAccountStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/tile/account');
      if (!response.ok) {
        throw new Error('Failed to fetch Tile account status');
      }
      const { data } = await response.json();
      setStatus(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
      setStatus(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const startOAuth = useCallback(() => {
    // Redirect to Tile OAuth flow
    window.location.href = '/api/tile/oauth/start';
  }, []);

  const unlinkAccount = useCallback(async (): Promise<boolean> => {
    setError(null);

    try {
      const response = await fetch('/api/tile/account', { method: 'DELETE' });
      if (!response.ok) {
        throw new Error('Failed to unlink Tile account');
      }
      setStatus({
        isLinked: false,
        email: null,
        linkedAt: null,
        deviceCount: 0,
        lastSyncAt: null,
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
      return false;
    }
  }, []);

  return {
    status,
    isLoading,
    error,
    refresh: fetchStatus,
    startOAuth,
    unlinkAccount,
  };
}

/**
 * Hook state for Tile device actions
 */
export interface UseTileDeviceActionsState {
  /** Whether an action is in progress */
  isLoading: boolean;
  /** Error message */
  error: string | null;
  /** Ring the Tile device */
  ring: (trackerId: string) => Promise<TileRingResult>;
  /** Set lost mode */
  setLostMode: (trackerId: string, isLost: boolean) => Promise<boolean>;
  /** Clear error */
  clearError: () => void;
}

/**
 * Hook for Tile device actions (ring, lost mode)
 *
 * @example
 * ```tsx
 * function TileDeviceActions({ tracker }: { tracker: TileTrackerWithProximity }) {
 *   const { ring, setLostMode, isLoading, error } = useTileDeviceActions();
 *
 *   return (
 *     <div>
 *       <Button onClick={() => ring(tracker.id)} disabled={isLoading}>
 *         Ring
 *       </Button>
 *       <Button onClick={() => setLostMode(tracker.id, true)} disabled={isLoading}>
 *         Mark as Lost
 *       </Button>
 *       {error && <p className="text-destructive">{error}</p>}
 *     </div>
 *   );
 * }
 * ```
 */
export function useTileDeviceActions(): UseTileDeviceActionsState {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ring = useCallback(async (trackerId: string): Promise<TileRingResult> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/tile/trackers/${trackerId}/ring`, {
        method: 'POST',
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMsg = data.error || 'Failed to ring Tile';
        setError(errorMsg);
        return { success: false, error: errorMsg };
      }

      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
      return { success: false, error: message };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const setLostMode = useCallback(
    async (trackerId: string, isLost: boolean): Promise<boolean> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`/api/tile/trackers/${trackerId}/lost`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isLost }),
        });

        if (!response.ok) {
          const data = await response.json();
          setError(data.error || 'Failed to set lost mode');
          return false;
        }

        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        setError(message);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    isLoading,
    error,
    ring,
    setLostMode,
    clearError,
  };
}

/**
 * Hook for proximity indicator styling
 * Returns CSS classes and labels for Tile tracker proximity
 */
export function useTileProximityIndicator(
  proximity: ProximityCategory,
  lastSeenAt: Date | null,
  tileLocation: { recordedAt: Date } | null
): {
  proximityClass: string;
  proximityLabel: string;
  isStale: boolean;
  pulseClass: string;
  hasCloudLocation: boolean;
} {
  // Check if data is stale (not seen via BLE in last 5 minutes)
  const isStale = !lastSeenAt || Date.now() - lastSeenAt.getTime() > 5 * 60 * 1000;

  // Check if we have recent cloud location
  const hasCloudLocation =
    tileLocation !== null &&
    Date.now() - tileLocation.recordedAt.getTime() < 24 * 60 * 60 * 1000; // Within 24 hours

  const proximityClass = isStale
    ? hasCloudLocation
      ? 'bg-purple-100 text-purple-700' // Cloud location available
      : 'bg-gray-100 text-gray-500'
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
    ? hasCloudLocation
      ? 'Last seen via Tile Network'
      : 'Not detected'
    : proximity === 'immediate'
      ? 'Very close'
      : proximity === 'near'
        ? 'Nearby'
        : proximity === 'medium'
          ? 'In range'
          : proximity === 'far'
            ? 'Far away'
            : 'Unknown';

  const pulseClass =
    !isStale && (proximity === 'immediate' || proximity === 'near') ? 'animate-pulse' : '';

  return {
    proximityClass,
    proximityLabel,
    isStale,
    pulseClass,
    hasCloudLocation,
  };
}

/**
 * Format Tile battery status for display
 */
export function formatTileBatteryStatus(
  status: 'ok' | 'low' | 'replace' | 'unknown'
): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'ok':
      return { label: 'Battery OK', className: 'text-green-600' };
    case 'low':
      return { label: 'Battery Low', className: 'text-yellow-600' };
    case 'replace':
      return { label: 'Replace Battery', className: 'text-red-600' };
    default:
      return { label: 'Unknown', className: 'text-gray-500' };
  }
}

/**
 * Format distance for display
 */
export function formatTileDistance(meters: number | null): string {
  if (meters === null) return 'Unknown';
  if (meters < 1) return '< 1m';
  if (meters < 10) return `~${Math.round(meters)}m`;
  return `~${Math.round(meters)}m away`;
}

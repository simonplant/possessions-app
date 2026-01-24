/**
 * Hook for AirTag functionality
 *
 * Provides React components with access to AirTag scanning and FindMy integration
 * with graceful degradation for unsupported platforms.
 *
 * HW-009: AirTag SDK integration - Apple tracker support
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  AirTagAvailability,
  AirTagScanResult,
  AirTagScanOptions,
  DiscoveredAirTag,
  FindMyAction,
} from '@/services/airtag';

/**
 * AirTag hook state
 */
export interface UseAirTagState {
  /** AirTag feature availability */
  availability: AirTagAvailability | null;
  /** Whether the hook has finished initializing */
  isReady: boolean;
  /** Whether a scan is currently in progress */
  isScanning: boolean;
  /** Error message from last operation */
  error: string | null;
  /** Discovered AirTags from last scan */
  discoveredAirTags: DiscoveredAirTag[];
  /** Platform-specific notes from last scan */
  platformNotes: string | null;

  /** Start scanning for AirTags */
  startScan: (options?: AirTagScanOptions) => Promise<AirTagScanResult>;
  /** Open FindMy app (iOS only) */
  openFindMy: (action?: FindMyAction) => Promise<boolean>;
  /** Clear discovered AirTags */
  clearDevices: () => void;
  /** Clear error message */
  clearError: () => void;
}

/**
 * AirTag service interface for lazy loading
 */
interface AirTagServiceInterface {
  initialize(): Promise<void>;
  checkAvailability(): Promise<AirTagAvailability>;
  scanForAirTags(options?: AirTagScanOptions): Promise<AirTagScanResult>;
  openFindMyApp(action?: FindMyAction): Promise<boolean>;
}

/**
 * Hook for AirTag operations
 *
 * @example
 * ```tsx
 * function AirTagScanner() {
 *   const {
 *     availability,
 *     isScanning,
 *     discoveredAirTags,
 *     startScan,
 *     openFindMy,
 *   } = useAirTag();
 *
 *   if (!availability?.isAvailable) {
 *     return <p>{availability?.statusMessage || 'Checking AirTag support...'}</p>;
 *   }
 *
 *   return (
 *     <div>
 *       <Button onClick={() => startScan()} disabled={isScanning}>
 *         {isScanning ? 'Scanning...' : 'Find AirTags'}
 *       </Button>
 *       {discoveredAirTags.map(tag => (
 *         <AirTagCard key={tag.deviceId} tag={tag} onFind={() => openFindMy('items')} />
 *       ))}
 *     </div>
 *   );
 * }
 * ```
 */
export function useAirTag(): UseAirTagState {
  const [availability, setAvailability] = useState<AirTagAvailability | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discoveredAirTags, setDiscoveredAirTags] = useState<DiscoveredAirTag[]>([]);
  const [platformNotes, setPlatformNotes] = useState<string | null>(null);

  const serviceRef = useRef<AirTagServiceInterface | null>(null);

  // Initialize on mount
  useEffect(() => {
    async function initialize() {
      try {
        // Dynamic import to handle SSR and missing dependencies gracefully
        const { getAirTagService } = await import('@/services/airtag');
        const service = getAirTagService();
        await service.initialize();
        serviceRef.current = service;

        const avail = await service.checkAvailability();
        setAvailability(avail);
      } catch {
        // AirTag service not available
        setAvailability({
          isAvailable: false,
          isIOS: false,
          hasBluetooth: false,
          canOpenFindMy: false,
          statusMessage: 'AirTag features not available',
        });
      }

      setIsReady(true);
    }

    initialize();
  }, []);

  const startScan = useCallback(
    async (options?: AirTagScanOptions): Promise<AirTagScanResult> => {
      if (!serviceRef.current) {
        const result: AirTagScanResult = {
          success: false,
          error: 'AirTag service not initialized',
          devices: [],
          durationMs: 0,
        };
        setError(result.error ?? null);
        return result;
      }

      setError(null);
      setIsScanning(true);

      try {
        const result = await serviceRef.current.scanForAirTags(options);

        if (result.success) {
          setDiscoveredAirTags(result.devices);
          setPlatformNotes(result.platformNotes || null);
        } else {
          setError(result.error || 'Scan failed');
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
    },
    []
  );

  const openFindMy = useCallback(async (action: FindMyAction = 'items'): Promise<boolean> => {
    if (!serviceRef.current) {
      setError('AirTag service not initialized');
      return false;
    }

    try {
      const success = await serviceRef.current.openFindMyApp(action);
      if (!success && availability && !availability.canOpenFindMy) {
        setError('FindMy app requires iOS');
      }
      return success;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to open FindMy';
      setError(message);
      return false;
    }
  }, [availability]);

  const clearDevices = useCallback(() => {
    setDiscoveredAirTags([]);
    setPlatformNotes(null);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    availability,
    isReady,
    isScanning,
    error,
    discoveredAirTags,
    platformNotes,
    startScan,
    openFindMy,
    clearDevices,
    clearError,
  };
}

/**
 * Hook for formatting AirTag proximity
 */
export function useAirTagProximity(
  proximity: DiscoveredAirTag['proximity'],
  discoveredAt: Date | null
): {
  proximityClass: string;
  proximityLabel: string;
  isStale: boolean;
} {
  // Check if data is stale (not seen in last 5 minutes)
  const isStale = !discoveredAt || Date.now() - discoveredAt.getTime() > 5 * 60 * 1000;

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

  return {
    proximityClass,
    proximityLabel,
    isStale,
  };
}

/**
 * Format device type for display
 */
export function formatDeviceType(
  deviceType: DiscoveredAirTag['deviceType']
): string {
  const labels: Record<DiscoveredAirTag['deviceType'], string> = {
    airtag: 'AirTag',
    airpods: 'AirPods',
    airpods_pro: 'AirPods Pro',
    airpods_max: 'AirPods Max',
    apple_watch: 'Apple Watch',
    macbook: 'MacBook',
    iphone: 'iPhone',
    ipad: 'iPad',
    unknown: 'Apple Device',
  };

  return labels[deviceType] || 'Apple Device';
}

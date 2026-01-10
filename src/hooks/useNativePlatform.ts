/**
 * Hook for accessing native platform features
 *
 * Provides React components with access to Capacitor native features
 * with graceful degradation for web browser usage.
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import type { DeviceCapabilities, DeepLinkState, Platform } from '@/lib/capacitor';

/**
 * Native platform hook state
 */
export interface UseNativePlatformState {
  /** Whether the hook has finished initializing */
  isReady: boolean;
  /** Whether running in native app (iOS/Android) */
  isNative: boolean;
  /** Current platform */
  platform: Platform;
  /** Device capabilities */
  capabilities: DeviceCapabilities | null;
  /** Most recent deep link that opened the app */
  deepLink: DeepLinkState | null;
  /** Whether the app is in foreground */
  isAppActive: boolean;
  /** Check if a specific feature is available */
  isFeatureAvailable: (feature: keyof DeviceCapabilities) => boolean;
  /** Re-check device capabilities */
  refreshCapabilities: () => Promise<void>;
}

/**
 * Default capabilities for web platform
 */
const WEB_CAPABILITIES: DeviceCapabilities = {
  hasCamera: typeof navigator !== 'undefined' && !!navigator.mediaDevices,
  hasNfc: false,
  hasBluetooth: false,
  hasFileSystem: false,
  isNative: false,
  platform: 'web',
  deviceInfo: null,
};

/**
 * Hook for accessing native platform features
 *
 * @example
 * ```tsx
 * function MyComponent() {
 *   const { isNative, platform, capabilities, deepLink } = useNativePlatform();
 *
 *   if (capabilities?.hasCamera) {
 *     return <CameraButton />;
 *   }
 *
 *   return <FileUploadButton />;
 * }
 * ```
 */
export function useNativePlatform(): UseNativePlatformState {
  const [isReady, setIsReady] = useState(false);
  const [isNative, setIsNative] = useState(false);
  const [platform, setPlatform] = useState<Platform>('web');
  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(null);
  const [deepLink, setDeepLink] = useState<DeepLinkState | null>(null);
  const [isAppActive, setIsAppActive] = useState(true);

  const refreshCapabilities = useCallback(async () => {
    try {
      // Dynamically import to avoid SSR issues
      const capacitor = await import('@/lib/capacitor');

      const isNativePlatform = capacitor.isNativePlatform();
      setIsNative(isNativePlatform);
      setPlatform(capacitor.getPlatform());

      if (isNativePlatform) {
        const caps = await capacitor.getDeviceCapabilities();
        setCapabilities(caps);
      } else {
        setCapabilities(WEB_CAPABILITIES);
      }
    } catch {
      // Capacitor not available, use web defaults
      setCapabilities(WEB_CAPABILITIES);
    }
  }, []);

  useEffect(() => {
    let deepLinkCleanup: (() => void) | undefined;
    let appStateCleanup: (() => void) | undefined;

    async function initialize() {
      try {
        const capacitor = await import('@/lib/capacitor');

        // Initialize native app features
        await capacitor.initializeNativeApp();

        // Get initial capabilities
        await refreshCapabilities();

        // Register deep link handler
        deepLinkCleanup = capacitor.registerDeepLinkHandler((state) => {
          setDeepLink(state);
        });

        // Register app state handler
        appStateCleanup = capacitor.registerAppStateHandler((active) => {
          setIsAppActive(active);
        });

        // Configure battery optimization
        await capacitor.configureBatteryOptimization();
      } catch {
        // Capacitor not available, use web defaults
        setCapabilities(WEB_CAPABILITIES);
      }

      setIsReady(true);
    }

    initialize();

    return () => {
      if (deepLinkCleanup) deepLinkCleanup();
      if (appStateCleanup) appStateCleanup();
    };
  }, [refreshCapabilities]);

  const isFeatureAvailable = useCallback(
    (feature: keyof DeviceCapabilities): boolean => {
      if (!capabilities) return false;
      const value = capabilities[feature];
      return typeof value === 'boolean' ? value : !!value;
    },
    [capabilities]
  );

  return {
    isReady,
    isNative,
    platform,
    capabilities,
    deepLink,
    isAppActive,
    isFeatureAvailable,
    refreshCapabilities,
  };
}

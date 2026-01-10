/**
 * Capacitor Native Platform Utilities
 *
 * Provides platform detection, native feature access, and graceful
 * degradation when running in web browser vs native app.
 */

import { Capacitor } from '@capacitor/core';
import { App, type URLOpenListenerEvent } from '@capacitor/app';
import { StatusBar, type Style as StatusBarStyle } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Device, type DeviceInfo } from '@capacitor/device';

/**
 * Platform types
 */
export type Platform = 'web' | 'ios' | 'android';

/**
 * Device capability information
 */
export interface DeviceCapabilities {
  hasCamera: boolean;
  hasNfc: boolean;
  hasBluetooth: boolean;
  hasFileSystem: boolean;
  isNative: boolean;
  platform: Platform;
  deviceInfo: DeviceInfo | null;
}

/**
 * App state for deep link handling
 */
export interface DeepLinkState {
  url: string | null;
  containerId: string | null;
  itemId: string | null;
}

/**
 * Check if running in native Capacitor environment
 */
export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Get the current platform
 */
export function getPlatform(): Platform {
  const platform = Capacitor.getPlatform();
  if (platform === 'ios' || platform === 'android') {
    return platform;
  }
  return 'web';
}

/**
 * Check if a specific plugin is available
 */
export function isPluginAvailable(pluginName: string): boolean {
  return Capacitor.isPluginAvailable(pluginName);
}

/**
 * Get device capabilities
 */
export async function getDeviceCapabilities(): Promise<DeviceCapabilities> {
  const isNative = isNativePlatform();
  const platform = getPlatform();

  let deviceInfo: DeviceInfo | null = null;
  if (isNative) {
    try {
      deviceInfo = await Device.getInfo();
    } catch {
      // Device info unavailable
    }
  }

  return {
    hasCamera: isPluginAvailable('Camera'),
    hasNfc: platform === 'android' || platform === 'ios',
    hasBluetooth: platform === 'android' || platform === 'ios',
    hasFileSystem: isPluginAvailable('Filesystem'),
    isNative,
    platform,
    deviceInfo,
  };
}

/**
 * Initialize the native app (call on app startup)
 */
export async function initializeNativeApp(): Promise<void> {
  if (!isNativePlatform()) {
    return;
  }

  try {
    // Hide splash screen after a short delay
    await SplashScreen.hide({
      fadeOutDuration: 300,
    });
  } catch {
    // Splash screen may not be available
  }

  try {
    // Configure status bar
    const platform = getPlatform();
    if (platform === 'ios' || platform === 'android') {
      await StatusBar.setStyle({ style: 'DARK' as StatusBarStyle });
    }
  } catch {
    // Status bar may not be available
  }
}

/**
 * Parse deep link URL and extract route information
 */
export function parseDeepLink(url: string): DeepLinkState {
  const state: DeepLinkState = {
    url,
    containerId: null,
    itemId: null,
  };

  try {
    // Handle possessions:// scheme
    // Format: possessions://container/{id} or possessions://item/{id}
    //
    // Note: URL API parses custom protocols differently - the first path segment
    // becomes the hostname. For possessions://container/abc123:
    //   - protocol: 'possessions:'
    //   - hostname: 'container'
    //   - pathname: '/abc123'
    const urlObj = new URL(url);

    if (urlObj.protocol === 'possessions:') {
      const resourceType = urlObj.hostname;
      const pathParts = urlObj.pathname.split('/').filter(Boolean);
      const resourceId = pathParts[0];

      if (resourceType === 'container' && resourceId) {
        state.containerId = resourceId;
      } else if (resourceType === 'item' && resourceId) {
        state.itemId = resourceId;
      }
    }
  } catch {
    // Invalid URL format
  }

  return state;
}

/**
 * Register handler for deep link events
 * Returns cleanup function
 */
export function registerDeepLinkHandler(
  handler: (state: DeepLinkState) => void
): (() => void) | undefined {
  if (!isNativePlatform()) {
    return undefined;
  }

  const listener = App.addListener('appUrlOpen', (event: URLOpenListenerEvent) => {
    const state = parseDeepLink(event.url);
    handler(state);
  });

  // Return cleanup function
  return () => {
    listener.then((l) => l.remove());
  };
}

/**
 * Register handler for app state changes (background/foreground)
 */
export function registerAppStateHandler(
  handler: (isActive: boolean) => void
): (() => void) | undefined {
  if (!isNativePlatform()) {
    return undefined;
  }

  const listener = App.addListener('appStateChange', ({ isActive }) => {
    handler(isActive);
  });

  return () => {
    listener.then((l) => l.remove());
  };
}

/**
 * Request permission with explanation
 */
export async function requestPermissionWithExplanation(
  permission: 'camera' | 'photos' | 'notifications',
  explanation: string
): Promise<boolean> {
  if (!isNativePlatform()) {
    // Browser will handle its own permission prompts
    return true;
  }

  // For now, just log the explanation - actual implementation
  // would show a native dialog before requesting permission
  console.log(`Permission request (${permission}): ${explanation}`);

  // The actual permission request is handled by the respective Capacitor plugins
  // when they're used (e.g., Camera.getPhoto() will prompt for camera permission)
  return true;
}

/**
 * Minimize battery impact by managing background operations
 */
export async function configureBatteryOptimization(): Promise<void> {
  if (!isNativePlatform()) {
    return;
  }

  // Battery optimization is handled by the native platform
  // This function serves as a hook for future background task management
  console.log('Battery optimization configured for native platform');
}

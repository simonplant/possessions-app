/**
 * Tests for Capacitor native platform utilities
 */

import {
  isNativePlatform,
  getPlatform,
  isPluginAvailable,
  getDeviceCapabilities,
  initializeNativeApp,
  parseDeepLink,
  registerDeepLinkHandler,
  registerAppStateHandler,
  requestPermissionWithExplanation,
  configureBatteryOptimization,
} from '../capacitor';

// Mock Capacitor modules
jest.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: jest.fn(),
    getPlatform: jest.fn(),
    isPluginAvailable: jest.fn(),
  },
}));

jest.mock('@capacitor/app', () => ({
  App: {
    addListener: jest.fn(),
  },
}));

jest.mock('@capacitor/status-bar', () => ({
  StatusBar: {
    setStyle: jest.fn(),
  },
}));

jest.mock('@capacitor/splash-screen', () => ({
  SplashScreen: {
    hide: jest.fn(),
  },
}));

jest.mock('@capacitor/device', () => ({
  Device: {
    getInfo: jest.fn(),
  },
}));

// Import mocked modules
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Device } from '@capacitor/device';

// Type the mocks
const mockedCapacitor = jest.mocked(Capacitor);
const mockedApp = jest.mocked(App);
const mockedStatusBar = jest.mocked(StatusBar);
const mockedSplashScreen = jest.mocked(SplashScreen);
const mockedDevice = jest.mocked(Device);

describe('Capacitor Platform Utilities', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('isNativePlatform', () => {
    it('should return true when running in native app', () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      expect(isNativePlatform()).toBe(true);
    });

    it('should return false when running in web browser', () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(false);
      expect(isNativePlatform()).toBe(false);
    });
  });

  describe('getPlatform', () => {
    it('should return ios when running on iOS', () => {
      mockedCapacitor.getPlatform.mockReturnValue('ios');
      expect(getPlatform()).toBe('ios');
    });

    it('should return android when running on Android', () => {
      mockedCapacitor.getPlatform.mockReturnValue('android');
      expect(getPlatform()).toBe('android');
    });

    it('should return web when running in browser', () => {
      mockedCapacitor.getPlatform.mockReturnValue('web');
      expect(getPlatform()).toBe('web');
    });

    it('should return web for unknown platforms', () => {
      mockedCapacitor.getPlatform.mockReturnValue('unknown');
      expect(getPlatform()).toBe('web');
    });
  });

  describe('isPluginAvailable', () => {
    it('should return true when plugin is available', () => {
      mockedCapacitor.isPluginAvailable.mockReturnValue(true);
      expect(isPluginAvailable('Camera')).toBe(true);
      expect(mockedCapacitor.isPluginAvailable).toHaveBeenCalledWith('Camera');
    });

    it('should return false when plugin is not available', () => {
      mockedCapacitor.isPluginAvailable.mockReturnValue(false);
      expect(isPluginAvailable('SomePlugin')).toBe(false);
    });
  });

  describe('getDeviceCapabilities', () => {
    it('should return capabilities for native iOS platform', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      mockedCapacitor.getPlatform.mockReturnValue('ios');
      mockedCapacitor.isPluginAvailable.mockReturnValue(true);
      mockedDevice.getInfo.mockResolvedValue({
        model: 'iPhone',
        platform: 'ios',
        operatingSystem: 'ios',
        osVersion: '16.0',
        manufacturer: 'Apple',
        isVirtual: false,
        webViewVersion: '16.0',
      });

      const capabilities = await getDeviceCapabilities();

      expect(capabilities.isNative).toBe(true);
      expect(capabilities.platform).toBe('ios');
      expect(capabilities.hasCamera).toBe(true);
      expect(capabilities.hasNfc).toBe(true);
      expect(capabilities.hasBluetooth).toBe(true);
      expect(capabilities.deviceInfo).toBeTruthy();
    });

    it('should return capabilities for native Android platform', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      mockedCapacitor.getPlatform.mockReturnValue('android');
      mockedCapacitor.isPluginAvailable.mockReturnValue(true);
      mockedDevice.getInfo.mockResolvedValue({
        model: 'Pixel',
        platform: 'android',
        operatingSystem: 'android',
        osVersion: '13',
        manufacturer: 'Google',
        isVirtual: false,
        webViewVersion: '113',
      });

      const capabilities = await getDeviceCapabilities();

      expect(capabilities.isNative).toBe(true);
      expect(capabilities.platform).toBe('android');
      expect(capabilities.hasNfc).toBe(true);
      expect(capabilities.hasBluetooth).toBe(true);
    });

    it('should return web capabilities when not native', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(false);
      mockedCapacitor.getPlatform.mockReturnValue('web');
      mockedCapacitor.isPluginAvailable.mockReturnValue(false);

      const capabilities = await getDeviceCapabilities();

      expect(capabilities.isNative).toBe(false);
      expect(capabilities.platform).toBe('web');
      expect(capabilities.hasNfc).toBe(false);
      expect(capabilities.hasBluetooth).toBe(false);
      expect(capabilities.deviceInfo).toBeNull();
    });

    it('should handle device info errors gracefully', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      mockedCapacitor.getPlatform.mockReturnValue('ios');
      mockedDevice.getInfo.mockRejectedValue(new Error('Device info unavailable'));

      const capabilities = await getDeviceCapabilities();

      expect(capabilities.isNative).toBe(true);
      expect(capabilities.deviceInfo).toBeNull();
    });
  });

  describe('initializeNativeApp', () => {
    it('should initialize native app features on iOS', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      mockedCapacitor.getPlatform.mockReturnValue('ios');
      mockedSplashScreen.hide.mockResolvedValue(undefined);
      mockedStatusBar.setStyle.mockResolvedValue(undefined);

      await initializeNativeApp();

      expect(mockedSplashScreen.hide).toHaveBeenCalledWith({ fadeOutDuration: 300 });
      expect(mockedStatusBar.setStyle).toHaveBeenCalledWith({ style: 'DARK' });
    });

    it('should initialize native app features on Android', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      mockedCapacitor.getPlatform.mockReturnValue('android');
      mockedSplashScreen.hide.mockResolvedValue(undefined);
      mockedStatusBar.setStyle.mockResolvedValue(undefined);

      await initializeNativeApp();

      expect(mockedSplashScreen.hide).toHaveBeenCalled();
      expect(mockedStatusBar.setStyle).toHaveBeenCalled();
    });

    it('should skip initialization on web', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(false);

      await initializeNativeApp();

      expect(mockedSplashScreen.hide).not.toHaveBeenCalled();
      expect(mockedStatusBar.setStyle).not.toHaveBeenCalled();
    });

    it('should handle splash screen errors gracefully', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      mockedCapacitor.getPlatform.mockReturnValue('ios');
      mockedSplashScreen.hide.mockRejectedValue(new Error('Splash screen error'));
      mockedStatusBar.setStyle.mockResolvedValue(undefined);

      // Should not throw
      await expect(initializeNativeApp()).resolves.not.toThrow();
    });

    it('should handle status bar errors gracefully', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      mockedCapacitor.getPlatform.mockReturnValue('ios');
      mockedSplashScreen.hide.mockResolvedValue(undefined);
      mockedStatusBar.setStyle.mockRejectedValue(new Error('Status bar error'));

      // Should not throw
      await expect(initializeNativeApp()).resolves.not.toThrow();
    });
  });

  describe('parseDeepLink', () => {
    it('should parse container deep link', () => {
      const result = parseDeepLink('possessions://container/abc123');

      expect(result.url).toBe('possessions://container/abc123');
      expect(result.containerId).toBe('abc123');
      expect(result.itemId).toBeNull();
    });

    it('should parse item deep link', () => {
      const result = parseDeepLink('possessions://item/xyz789');

      expect(result.url).toBe('possessions://item/xyz789');
      expect(result.itemId).toBe('xyz789');
      expect(result.containerId).toBeNull();
    });

    it('should handle unknown paths', () => {
      const result = parseDeepLink('possessions://unknown/path');

      expect(result.url).toBe('possessions://unknown/path');
      expect(result.containerId).toBeNull();
      expect(result.itemId).toBeNull();
    });

    it('should handle invalid URLs', () => {
      const result = parseDeepLink('not-a-valid-url');

      expect(result.url).toBe('not-a-valid-url');
      expect(result.containerId).toBeNull();
      expect(result.itemId).toBeNull();
    });

    it('should handle non-possessions URLs', () => {
      const result = parseDeepLink('https://example.com/container/abc');

      expect(result.containerId).toBeNull();
    });

    it('should handle deep links with trailing slashes', () => {
      const result = parseDeepLink('possessions://container/abc123/');

      expect(result.containerId).toBe('abc123');
    });

    it('should handle empty path segments', () => {
      const result = parseDeepLink('possessions://container/');

      expect(result.containerId).toBeNull();
    });
  });

  describe('registerDeepLinkHandler', () => {
    it('should register handler on native platform', () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      const mockRemove = jest.fn();
      mockedApp.addListener.mockResolvedValue({ remove: mockRemove });

      const handler = jest.fn();
      const cleanup = registerDeepLinkHandler(handler);

      expect(mockedApp.addListener).toHaveBeenCalledWith('appUrlOpen', expect.any(Function));
      expect(typeof cleanup).toBe('function');
    });

    it('should not register handler on web platform', () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(false);

      const handler = jest.fn();
      const cleanup = registerDeepLinkHandler(handler);

      expect(mockedApp.addListener).not.toHaveBeenCalled();
      expect(cleanup).toBeUndefined();
    });

    it('should call handler with parsed deep link', () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      let capturedCallback: ((event: { url: string }) => void) | null = null;
      (mockedApp.addListener as jest.Mock).mockImplementation(
        (eventName: string, callback: (event: { url: string }) => void) => {
          capturedCallback = callback;
          return Promise.resolve({ remove: jest.fn() });
        }
      );

      const handler = jest.fn();
      registerDeepLinkHandler(handler);

      // Simulate deep link event
      capturedCallback!({ url: 'possessions://container/test123' });

      expect(handler).toHaveBeenCalledWith({
        url: 'possessions://container/test123',
        containerId: 'test123',
        itemId: null,
      });
    });
  });

  describe('registerAppStateHandler', () => {
    it('should register handler on native platform', () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      const mockRemove = jest.fn();
      mockedApp.addListener.mockResolvedValue({ remove: mockRemove });

      const handler = jest.fn();
      const cleanup = registerAppStateHandler(handler);

      expect(mockedApp.addListener).toHaveBeenCalledWith('appStateChange', expect.any(Function));
      expect(typeof cleanup).toBe('function');
    });

    it('should not register handler on web platform', () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(false);

      const handler = jest.fn();
      const cleanup = registerAppStateHandler(handler);

      expect(cleanup).toBeUndefined();
    });

    it('should call handler with app state', () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      let capturedCallback: ((state: { isActive: boolean }) => void) | null = null;
      (mockedApp.addListener as jest.Mock).mockImplementation(
        (eventName: string, callback: (state: { isActive: boolean }) => void) => {
          capturedCallback = callback;
          return Promise.resolve({ remove: jest.fn() });
        }
      );

      const handler = jest.fn();
      registerAppStateHandler(handler);

      // Simulate app going to background
      capturedCallback!({ isActive: false });
      expect(handler).toHaveBeenCalledWith(false);

      // Simulate app coming to foreground
      capturedCallback!({ isActive: true });
      expect(handler).toHaveBeenCalledWith(true);
    });
  });

  describe('requestPermissionWithExplanation', () => {
    it('should return true on web platform', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(false);

      const result = await requestPermissionWithExplanation(
        'camera',
        'Need camera for photos'
      );

      expect(result).toBe(true);
    });

    it('should log explanation on native platform', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      await requestPermissionWithExplanation('camera', 'Need camera for photos');

      expect(consoleSpy).toHaveBeenCalledWith(
        'Permission request (camera): Need camera for photos'
      );
      consoleSpy.mockRestore();
    });
  });

  describe('configureBatteryOptimization', () => {
    it('should skip configuration on web', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(false);
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      await configureBatteryOptimization();

      expect(consoleSpy).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    it('should configure optimization on native', async () => {
      mockedCapacitor.isNativePlatform.mockReturnValue(true);
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      await configureBatteryOptimization();

      expect(consoleSpy).toHaveBeenCalledWith(
        'Battery optimization configured for native platform'
      );
      consoleSpy.mockRestore();
    });
  });
});

/**
 * @jest-environment jsdom
 */

/**
 * Tests for useNativePlatform hook
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import { useNativePlatform } from '../useNativePlatform';

// Mock the capacitor module
const mockCapacitor = {
  isNativePlatform: jest.fn(),
  getPlatform: jest.fn(),
  getDeviceCapabilities: jest.fn(),
  initializeNativeApp: jest.fn(),
  registerDeepLinkHandler: jest.fn(),
  registerAppStateHandler: jest.fn(),
  configureBatteryOptimization: jest.fn(),
};

jest.mock('@/lib/capacitor', () => mockCapacitor);

describe('useNativePlatform', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Default mock implementations
    mockCapacitor.isNativePlatform.mockReturnValue(false);
    mockCapacitor.getPlatform.mockReturnValue('web');
    mockCapacitor.getDeviceCapabilities.mockResolvedValue({
      hasCamera: true,
      hasNfc: false,
      hasBluetooth: false,
      hasFileSystem: false,
      isNative: false,
      platform: 'web',
      deviceInfo: null,
    });
    mockCapacitor.initializeNativeApp.mockResolvedValue(undefined);
    mockCapacitor.registerDeepLinkHandler.mockReturnValue(undefined);
    mockCapacitor.registerAppStateHandler.mockReturnValue(undefined);
    mockCapacitor.configureBatteryOptimization.mockResolvedValue(undefined);
  });

  it('should initialize with loading state', () => {
    const { result } = renderHook(() => useNativePlatform());

    // Initially not ready
    expect(result.current.isReady).toBe(false);
  });

  it('should detect web platform', async () => {
    const { result } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.isNative).toBe(false);
    expect(result.current.platform).toBe('web');
  });

  it('should detect native iOS platform', async () => {
    mockCapacitor.isNativePlatform.mockReturnValue(true);
    mockCapacitor.getPlatform.mockReturnValue('ios');
    mockCapacitor.getDeviceCapabilities.mockResolvedValue({
      hasCamera: true,
      hasNfc: true,
      hasBluetooth: true,
      hasFileSystem: true,
      isNative: true,
      platform: 'ios',
      deviceInfo: { model: 'iPhone' },
    });

    const { result } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.isNative).toBe(true);
    expect(result.current.platform).toBe('ios');
    expect(result.current.capabilities?.hasNfc).toBe(true);
  });

  it('should detect native Android platform', async () => {
    mockCapacitor.isNativePlatform.mockReturnValue(true);
    mockCapacitor.getPlatform.mockReturnValue('android');
    mockCapacitor.getDeviceCapabilities.mockResolvedValue({
      hasCamera: true,
      hasNfc: true,
      hasBluetooth: true,
      hasFileSystem: true,
      isNative: true,
      platform: 'android',
      deviceInfo: { model: 'Pixel' },
    });

    const { result } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.isNative).toBe(true);
    expect(result.current.platform).toBe('android');
  });

  it('should initialize native app features', async () => {
    mockCapacitor.isNativePlatform.mockReturnValue(true);

    renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(mockCapacitor.initializeNativeApp).toHaveBeenCalled();
    });
  });

  it('should register deep link handler on native', async () => {
    mockCapacitor.isNativePlatform.mockReturnValue(true);
    const cleanupFn = jest.fn();
    mockCapacitor.registerDeepLinkHandler.mockReturnValue(cleanupFn);

    const { unmount } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(mockCapacitor.registerDeepLinkHandler).toHaveBeenCalled();
    });

    unmount();
    expect(cleanupFn).toHaveBeenCalled();
  });

  it('should register app state handler on native', async () => {
    mockCapacitor.isNativePlatform.mockReturnValue(true);
    const cleanupFn = jest.fn();
    mockCapacitor.registerAppStateHandler.mockReturnValue(cleanupFn);

    const { unmount } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(mockCapacitor.registerAppStateHandler).toHaveBeenCalled();
    });

    unmount();
    expect(cleanupFn).toHaveBeenCalled();
  });

  it('should configure battery optimization', async () => {
    mockCapacitor.isNativePlatform.mockReturnValue(true);

    renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(mockCapacitor.configureBatteryOptimization).toHaveBeenCalled();
    });
  });

  it('should update deep link state when handler is called', async () => {
    mockCapacitor.isNativePlatform.mockReturnValue(true);

    let capturedHandler: ((state: { url: string; containerId: string | null; itemId: string | null }) => void) | null = null;
    mockCapacitor.registerDeepLinkHandler.mockImplementation((handler) => {
      capturedHandler = handler;
      return jest.fn();
    });

    const { result } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.deepLink).toBeNull();

    // Simulate deep link
    act(() => {
      capturedHandler!({
        url: 'possessions://container/test123',
        containerId: 'test123',
        itemId: null,
      });
    });

    expect(result.current.deepLink).toEqual({
      url: 'possessions://container/test123',
      containerId: 'test123',
      itemId: null,
    });
  });

  it('should update app active state when handler is called', async () => {
    mockCapacitor.isNativePlatform.mockReturnValue(true);

    let capturedHandler: ((isActive: boolean) => void) | null = null;
    mockCapacitor.registerAppStateHandler.mockImplementation((handler) => {
      capturedHandler = handler;
      return jest.fn();
    });

    const { result } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.isAppActive).toBe(true);

    // Simulate app going to background
    act(() => {
      capturedHandler!(false);
    });

    expect(result.current.isAppActive).toBe(false);

    // Simulate app coming to foreground
    act(() => {
      capturedHandler!(true);
    });

    expect(result.current.isAppActive).toBe(true);
  });

  it('should provide isFeatureAvailable helper', async () => {
    // Set up as native platform so getDeviceCapabilities is called
    mockCapacitor.isNativePlatform.mockReturnValue(true);
    mockCapacitor.getPlatform.mockReturnValue('ios');
    mockCapacitor.getDeviceCapabilities.mockResolvedValue({
      hasCamera: true,
      hasNfc: false,
      hasBluetooth: true,
      hasFileSystem: false,
      isNative: true,
      platform: 'ios',
      deviceInfo: null,
    });

    const { result } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.isFeatureAvailable('hasCamera')).toBe(true);
    expect(result.current.isFeatureAvailable('hasNfc')).toBe(false);
    expect(result.current.isFeatureAvailable('hasBluetooth')).toBe(true);
    expect(result.current.isFeatureAvailable('hasFileSystem')).toBe(false);
  });

  it('should return false for features when capabilities not loaded', () => {
    const { result } = renderHook(() => useNativePlatform());

    // Before initialization completes
    expect(result.current.isFeatureAvailable('hasCamera')).toBe(false);
  });

  it('should provide refreshCapabilities function', async () => {
    // Set up as native platform so getDeviceCapabilities is called
    mockCapacitor.isNativePlatform.mockReturnValue(true);
    mockCapacitor.getPlatform.mockReturnValue('ios');
    mockCapacitor.getDeviceCapabilities.mockResolvedValue({
      hasCamera: true,
      hasNfc: true,
      hasBluetooth: true,
      hasFileSystem: true,
      isNative: true,
      platform: 'ios',
      deviceInfo: null,
    });

    const { result } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    // Clear the call count
    mockCapacitor.getDeviceCapabilities.mockClear();

    // Refresh capabilities
    await act(async () => {
      await result.current.refreshCapabilities();
    });

    expect(mockCapacitor.getDeviceCapabilities).toHaveBeenCalled();
  });

  it('should handle capacitor import errors gracefully', async () => {
    // Simulate module not available
    mockCapacitor.isNativePlatform.mockImplementation(() => {
      throw new Error('Module not found');
    });

    const { result } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    // Should fall back to web capabilities
    expect(result.current.capabilities?.platform).toBe('web');
    expect(result.current.capabilities?.isNative).toBe(false);
  });

  it('should provide default capabilities for web', async () => {
    const { result } = renderHook(() => useNativePlatform());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.capabilities).toBeDefined();
    expect(result.current.capabilities?.isNative).toBe(false);
    expect(result.current.capabilities?.platform).toBe('web');
  });
});

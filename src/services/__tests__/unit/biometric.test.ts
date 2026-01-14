/**
 * @jest-environment node
 */

/**
 * Tests for BiometricService
 *
 * A1-004: Biometric authentication - Face ID / Touch ID for app access
 *
 * Tests the biometric authentication service including:
 * - Availability checking
 * - Authentication flow
 * - Settings management
 * - Session validation
 */

import {
  BiometricScanner,
  getBiometricScanner,
  type BiometricSettings,
} from '@/services/biometric';

// Mock the dynamic imports
jest.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: jest.fn(),
    getPlatform: jest.fn(),
    isPluginAvailable: jest.fn(),
  },
}));

jest.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: jest.fn(),
    set: jest.fn(),
    remove: jest.fn(),
  },
}));

describe('BiometricScanner', () => {
  let scanner: BiometricScanner;
  let mockCapacitor: {
    Capacitor: {
      isNativePlatform: jest.Mock;
      getPlatform: jest.Mock;
    };
  };
  let mockPreferences: {
    get: jest.Mock;
    set: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    // Reset the singleton for each test
    // @ts-expect-error - Accessing private static for testing
    BiometricScanner.instance = null;
    scanner = getBiometricScanner();

    // Get mock references
    const capacitorModule = await import('@capacitor/core');
    mockCapacitor = {
      Capacitor: {
        isNativePlatform: capacitorModule.Capacitor.isNativePlatform as jest.Mock,
        getPlatform: capacitorModule.Capacitor.getPlatform as jest.Mock,
      },
    };
    const prefsModule = await import('@capacitor/preferences');
    mockPreferences = prefsModule.Preferences as unknown as typeof mockPreferences;

    // Default: not on native platform
    mockCapacitor.Capacitor.isNativePlatform.mockReturnValue(false);
  });

  describe('getInstance', () => {
    it('should return a singleton instance', () => {
      const instance1 = getBiometricScanner();
      const instance2 = getBiometricScanner();
      expect(instance1).toBe(instance2);
    });
  });

  describe('checkAvailability', () => {
    it('should return not available when not on native platform', async () => {
      (mockCapacitor.Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);

      const result = await scanner.checkAvailability();

      expect(result.isAvailable).toBe(false);
      expect(result.isEnrolled).toBe(false);
      expect(result.biometryType).toBe('none');
      expect(result.errorMessage).toContain('not available');
    });

    it('should cache availability result', async () => {
      (mockCapacitor.Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);

      const result1 = await scanner.checkAvailability();
      const result2 = await scanner.checkAvailability();

      expect(result1).toEqual(result2);
    });

    it('should clear cache when requested', async () => {
      (mockCapacitor.Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);

      await scanner.checkAvailability();
      scanner.clearAvailabilityCache();

      // After clearing, it should re-check
      const result = await scanner.checkAvailability();
      expect(result.isAvailable).toBe(false);
    });
  });

  describe('authenticate', () => {
    it('should return not available error when not on native platform', async () => {
      (mockCapacitor.Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);

      const result = await scanner.authenticate('Test');

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('not_available');
    });
  });

  describe('isSessionValid', () => {
    beforeEach(() => {
      // Enable native platform for Preferences tests
      mockCapacitor.Capacitor.isNativePlatform.mockReturnValue(true);
    });

    it('should return true when biometric is not enabled', async () => {
      mockPreferences.get.mockResolvedValue({ value: null });

      const result = await scanner.isSessionValid();

      expect(result).toBe(true);
    });

    it('should return false when no previous auth exists', async () => {
      const settings: BiometricSettings = {
        enabled: true,
        userId: 'user-1',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: new Date().toISOString(),
      };

      mockPreferences.get.mockImplementation(async ({ key }) => {
        if (key === 'biometric_settings') {
          return { value: JSON.stringify(settings) };
        }
        return { value: null }; // No last auth
      });

      const result = await scanner.isSessionValid();

      expect(result).toBe(false);
    });

    it('should return true when last auth is within timeout', async () => {
      const now = Date.now();
      const fiveMinutesAgo = new Date(now - 5 * 60 * 1000).toISOString();

      const settings: BiometricSettings = {
        enabled: true,
        userId: 'user-1',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: new Date().toISOString(),
      };

      mockPreferences.get.mockImplementation(async ({ key }) => {
        if (key === 'biometric_settings') {
          return { value: JSON.stringify(settings) };
        }
        if (key === 'biometric_last_auth') {
          return { value: fiveMinutesAgo };
        }
        return { value: null };
      });

      const result = await scanner.isSessionValid();

      expect(result).toBe(true);
    });

    it('should return false when last auth is beyond timeout', async () => {
      const now = Date.now();
      const twentyMinutesAgo = new Date(now - 20 * 60 * 1000).toISOString();

      const settings: BiometricSettings = {
        enabled: true,
        userId: 'user-1',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: new Date().toISOString(),
      };

      mockPreferences.get.mockImplementation(async ({ key }) => {
        if (key === 'biometric_settings') {
          return { value: JSON.stringify(settings) };
        }
        if (key === 'biometric_last_auth') {
          return { value: twentyMinutesAgo };
        }
        return { value: null };
      });

      const result = await scanner.isSessionValid();

      expect(result).toBe(false);
    });
  });

  describe('getSettings', () => {
    beforeEach(() => {
      // Enable native platform for Preferences tests
      mockCapacitor.Capacitor.isNativePlatform.mockReturnValue(true);
    });

    it('should return null when no settings exist', async () => {
      mockPreferences.get.mockResolvedValue({ value: null });

      const result = await scanner.getSettings();

      expect(result).toBeNull();
    });

    it('should return parsed settings when they exist', async () => {
      const settings: BiometricSettings = {
        enabled: true,
        userId: 'user-1',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: '2026-01-11T12:00:00Z',
      };

      mockPreferences.get.mockResolvedValue({ value: JSON.stringify(settings) });

      const result = await scanner.getSettings();

      expect(result).toEqual(settings);
    });
  });

  describe('saveSettings', () => {
    beforeEach(() => {
      // Enable native platform for Preferences tests
      mockCapacitor.Capacitor.isNativePlatform.mockReturnValue(true);
    });

    it('should save settings with updated timestamp', async () => {
      mockPreferences.set.mockResolvedValue(undefined);

      const settings: BiometricSettings = {
        enabled: true,
        userId: 'user-1',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: '2026-01-11T12:00:00Z',
      };

      const result = await scanner.saveSettings(settings);

      expect(result).toBe(true);
      expect(mockPreferences.set).toHaveBeenCalledWith({
        key: 'biometric_settings',
        value: expect.stringContaining('"enabled":true'),
      });
    });
  });

  describe('disableBiometric', () => {
    beforeEach(() => {
      // Enable native platform for Preferences tests
      mockCapacitor.Capacitor.isNativePlatform.mockReturnValue(true);
    });

    it('should remove settings and last auth', async () => {
      mockPreferences.remove.mockResolvedValue(undefined);

      const result = await scanner.disableBiometric();

      expect(result).toBe(true);
      expect(mockPreferences.remove).toHaveBeenCalledTimes(2);
      expect(mockPreferences.remove).toHaveBeenCalledWith({ key: 'biometric_settings' });
      expect(mockPreferences.remove).toHaveBeenCalledWith({ key: 'biometric_last_auth' });
    });
  });

  describe('updateSessionTimeout', () => {
    beforeEach(() => {
      // Enable native platform for Preferences tests
      mockCapacitor.Capacitor.isNativePlatform.mockReturnValue(true);
    });

    it('should update timeout in settings', async () => {
      const settings: BiometricSettings = {
        enabled: true,
        userId: 'user-1',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: '2026-01-11T12:00:00Z',
      };

      mockPreferences.get.mockResolvedValue({ value: JSON.stringify(settings) });
      mockPreferences.set.mockResolvedValue(undefined);

      const result = await scanner.updateSessionTimeout(30);

      expect(result).toBe(true);
      expect(mockPreferences.set).toHaveBeenCalledWith({
        key: 'biometric_settings',
        value: expect.stringContaining('"sessionTimeoutMinutes":30'),
      });
    });

    it('should return false when no settings exist', async () => {
      mockPreferences.get.mockResolvedValue({ value: null });

      const result = await scanner.updateSessionTimeout(30);

      expect(result).toBe(false);
    });
  });

  describe('updateDestructiveProtection', () => {
    beforeEach(() => {
      // Enable native platform for Preferences tests
      mockCapacitor.Capacitor.isNativePlatform.mockReturnValue(true);
    });

    it('should update destructive protection in settings', async () => {
      const settings: BiometricSettings = {
        enabled: true,
        userId: 'user-1',
        sessionTimeoutMinutes: 15,
        requireForDestructive: false,
        updatedAt: '2026-01-11T12:00:00Z',
      };

      mockPreferences.get.mockResolvedValue({ value: JSON.stringify(settings) });
      mockPreferences.set.mockResolvedValue(undefined);

      const result = await scanner.updateDestructiveProtection(true);

      expect(result).toBe(true);
      expect(mockPreferences.set).toHaveBeenCalledWith({
        key: 'biometric_settings',
        value: expect.stringContaining('"requireForDestructive":true'),
      });
    });
  });

  describe('getBiometryDisplayName', () => {
    it('should return Face ID for faceId type', () => {
      const name = scanner.getBiometryDisplayName('faceId');
      expect(name).toBe('Face ID');
    });

    it('should return Touch ID for touchId type', () => {
      const name = scanner.getBiometryDisplayName('touchId');
      expect(name).toBe('Touch ID');
    });

    it('should return Fingerprint for fingerprint type', () => {
      const name = scanner.getBiometryDisplayName('fingerprint');
      expect(name).toBe('Fingerprint');
    });

    it('should return Biometric for none type', () => {
      const name = scanner.getBiometryDisplayName('none');
      expect(name).toBe('Biometric');
    });
  });
});

describe('Error handling', () => {
  let scanner: BiometricScanner;

  beforeEach(async () => {
    jest.clearAllMocks();
    // @ts-expect-error - Accessing private static for testing
    BiometricScanner.instance = null;
    scanner = getBiometricScanner();

    // Enable native platform for Preferences tests
    const capacitorModule = await import('@capacitor/core');
    (capacitorModule.Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
  });

  it('should handle getSettings errors gracefully', async () => {
    const mockPreferences = await import('@capacitor/preferences');
    (mockPreferences.Preferences.get as jest.Mock).mockRejectedValue(new Error('Storage error'));

    const result = await scanner.getSettings();

    expect(result).toBeNull();
  });

  it('should handle saveSettings errors gracefully', async () => {
    const mockPreferences = await import('@capacitor/preferences');
    (mockPreferences.Preferences.set as jest.Mock).mockRejectedValue(new Error('Storage error'));

    const settings: BiometricSettings = {
      enabled: true,
      userId: 'user-1',
      sessionTimeoutMinutes: 15,
      requireForDestructive: true,
      updatedAt: new Date().toISOString(),
    };

    const result = await scanner.saveSettings(settings);

    expect(result).toBe(false);
  });

  it('should handle isSessionValid errors gracefully', async () => {
    const mockPreferences = await import('@capacitor/preferences');
    (mockPreferences.Preferences.get as jest.Mock).mockRejectedValue(new Error('Storage error'));

    const result = await scanner.isSessionValid();

    // When settings can't be loaded, treat as biometric not enabled (session valid)
    // This is fail-open for session validity - user isn't locked out due to storage errors
    expect(result).toBe(true);
  });
});

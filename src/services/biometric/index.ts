/**
 * Biometric Authentication Service
 *
 * Provides Face ID / Touch ID authentication for app access and sensitive operations.
 * Uses @capacitor-community/biometric-auth plugin for native biometric access
 * with graceful fallback for unsupported platforms.
 *
 * A1-004: Biometric authentication - Face ID / Touch ID for app access
 */

import { logError } from '@/lib/error-logger';

/**
 * Biometric availability result
 */
export interface BiometricAvailability {
  /** Whether biometric hardware is available */
  isAvailable: boolean;
  /** Whether biometrics are enrolled (Face ID / Touch ID set up) */
  isEnrolled: boolean;
  /** Type of biometric available */
  biometryType: BiometryType;
  /** Error message if not available */
  errorMessage?: string;
}

/**
 * Biometry type enum
 */
export type BiometryType =
  | 'faceId'
  | 'touchId'
  | 'fingerprint'
  | 'iris'
  | 'none';

/**
 * Biometric authentication result
 */
export interface BiometricAuthResult {
  /** Whether authentication was successful */
  success: boolean;
  /** Error message if authentication failed */
  error?: string;
  /** Error code for programmatic handling */
  errorCode?: BiometricErrorCode;
  /** Timestamp of authentication */
  authenticatedAt?: Date;
}

/**
 * Error codes for biometric authentication
 */
export type BiometricErrorCode =
  | 'not_available'
  | 'not_enrolled'
  | 'user_cancelled'
  | 'lockout'
  | 'system_cancelled'
  | 'fallback_requested'
  | 'unknown';

/**
 * Biometric settings stored on device
 */
export interface BiometricSettings {
  /** Whether biometric auth is enabled */
  enabled: boolean;
  /** User ID associated with these settings */
  userId: string;
  /** Last successful biometric auth timestamp */
  lastAuthAt?: string;
  /** Session timeout in minutes (requires re-auth after this) */
  sessionTimeoutMinutes: number;
  /** Whether to require biometric for destructive operations */
  requireForDestructive: boolean;
  /** When these settings were last updated */
  updatedAt: string;
}

// Default session timeout (15 minutes)
const DEFAULT_SESSION_TIMEOUT_MINUTES = 15;

// Storage keys
const STORAGE_KEY_SETTINGS = 'biometric_settings';
const STORAGE_KEY_LAST_AUTH = 'biometric_last_auth';

/**
 * BiometricScanner - Client-side biometric authentication manager
 *
 * This is a singleton that manages biometric authentication.
 * Uses @capacitor-community/biometric-auth plugin for native access.
 */
export class BiometricScanner {
  private static instance: BiometricScanner | null = null;
  private biometricPlugin: BiometricPluginInterface | null = null;
  private preferencesPlugin: PreferencesPluginInterface | null = null;
  private cachedAvailability: BiometricAvailability | null = null;

  private constructor() {}

  static getInstance(): BiometricScanner {
    if (!BiometricScanner.instance) {
      BiometricScanner.instance = new BiometricScanner();
    }
    return BiometricScanner.instance;
  }

  /**
   * Check if biometric authentication is available on this device
   */
  async checkAvailability(): Promise<BiometricAvailability> {
    // Return cached result if available
    if (this.cachedAvailability) {
      return this.cachedAvailability;
    }

    try {
      const plugin = await this.getPlugin();
      if (!plugin) {
        return {
          isAvailable: false,
          isEnrolled: false,
          biometryType: 'none',
          errorMessage: 'Biometric authentication not available on this platform',
        };
      }

      const result = await plugin.checkBiometry();

      this.cachedAvailability = {
        isAvailable: result.isAvailable,
        isEnrolled: result.strongBiometryIsAvailable || result.isAvailable,
        biometryType: this.mapBiometryType(result.biometryType),
        errorMessage: result.errorMessage,
      };

      return this.cachedAvailability;
    } catch (error) {
      logError(error, {
        componentName: 'BiometricService',
        userAction: 'checkAvailability',
      });

      return {
        isAvailable: false,
        isEnrolled: false,
        biometryType: 'none',
        errorMessage: 'Failed to check biometric availability',
      };
    }
  }

  /**
   * Clear the cached availability (useful when device state changes)
   */
  clearAvailabilityCache(): void {
    this.cachedAvailability = null;
  }

  /**
   * Authenticate using biometrics (Face ID / Touch ID)
   */
  async authenticate(reason?: string): Promise<BiometricAuthResult> {
    try {
      const plugin = await this.getPlugin();
      if (!plugin) {
        return {
          success: false,
          error: 'Biometric authentication not available',
          errorCode: 'not_available',
        };
      }

      // Check availability first
      const availability = await this.checkAvailability();
      if (!availability.isAvailable) {
        return {
          success: false,
          error: availability.errorMessage || 'Biometrics not available',
          errorCode: 'not_available',
        };
      }

      if (!availability.isEnrolled) {
        return {
          success: false,
          error: 'No biometrics enrolled. Please set up Face ID or Touch ID in your device settings.',
          errorCode: 'not_enrolled',
        };
      }

      // Perform authentication
      await plugin.authenticate({
        reason: reason || 'Unlock Possessions',
        title: 'Authentication Required',
        subtitle: reason || 'Verify your identity to continue',
        negativeButtonText: 'Use Password',
        allowDeviceCredential: true, // Allow fallback to PIN/password
      });

      // If we get here, authentication succeeded
      const authenticatedAt = new Date();

      // Update last auth timestamp
      await this.updateLastAuthTime(authenticatedAt);

      return {
        success: true,
        authenticatedAt,
      };
    } catch (error) {
      const biometricError = error as BiometricPluginError;
      const errorCode = this.mapErrorCode(biometricError);

      // Only log unexpected errors
      if (errorCode !== 'user_cancelled' && errorCode !== 'fallback_requested') {
        logError(error, {
          componentName: 'BiometricService',
          userAction: 'authenticate',
          metadata: { errorCode },
        });
      }

      return {
        success: false,
        error: this.getErrorMessage(errorCode),
        errorCode,
      };
    }
  }

  /**
   * Check if the session is still valid (within timeout)
   */
  async isSessionValid(): Promise<boolean> {
    try {
      const settings = await this.getSettings();
      if (!settings || !settings.enabled) {
        // If biometric is not enabled, session is always valid
        return true;
      }

      const lastAuth = await this.getLastAuthTime();
      if (!lastAuth) {
        // No previous auth, session is invalid
        return false;
      }

      const timeoutMs = settings.sessionTimeoutMinutes * 60 * 1000;
      const elapsed = Date.now() - lastAuth.getTime();

      return elapsed < timeoutMs;
    } catch {
      return false;
    }
  }

  /**
   * Get biometric settings for a user
   */
  async getSettings(): Promise<BiometricSettings | null> {
    try {
      const prefs = await this.getPreferencesPlugin();
      if (!prefs) return null;

      const { value } = await prefs.get({ key: STORAGE_KEY_SETTINGS });
      if (!value) return null;

      return JSON.parse(value) as BiometricSettings;
    } catch {
      return null;
    }
  }

  /**
   * Save biometric settings
   */
  async saveSettings(settings: BiometricSettings): Promise<boolean> {
    try {
      const prefs = await this.getPreferencesPlugin();
      if (!prefs) return false;

      await prefs.set({
        key: STORAGE_KEY_SETTINGS,
        value: JSON.stringify({
          ...settings,
          updatedAt: new Date().toISOString(),
        }),
      });

      return true;
    } catch (error) {
      logError(error, {
        componentName: 'BiometricService',
        userAction: 'saveSettings',
      });
      return false;
    }
  }

  /**
   * Enable biometric authentication for a user
   */
  async enableBiometric(userId: string): Promise<BiometricAuthResult> {
    // First verify biometric works
    const authResult = await this.authenticate(
      'Verify your identity to enable biometric login'
    );

    if (!authResult.success) {
      return authResult;
    }

    // Save settings
    const settings: BiometricSettings = {
      enabled: true,
      userId,
      lastAuthAt: authResult.authenticatedAt?.toISOString(),
      sessionTimeoutMinutes: DEFAULT_SESSION_TIMEOUT_MINUTES,
      requireForDestructive: true,
      updatedAt: new Date().toISOString(),
    };

    const saved = await this.saveSettings(settings);
    if (!saved) {
      return {
        success: false,
        error: 'Failed to save biometric settings',
        errorCode: 'unknown',
      };
    }

    return authResult;
  }

  /**
   * Disable biometric authentication
   */
  async disableBiometric(): Promise<boolean> {
    try {
      const prefs = await this.getPreferencesPlugin();
      if (!prefs) return false;

      await prefs.remove({ key: STORAGE_KEY_SETTINGS });
      await prefs.remove({ key: STORAGE_KEY_LAST_AUTH });

      return true;
    } catch (error) {
      logError(error, {
        componentName: 'BiometricService',
        userAction: 'disableBiometric',
      });
      return false;
    }
  }

  /**
   * Update session timeout setting
   */
  async updateSessionTimeout(minutes: number): Promise<boolean> {
    const settings = await this.getSettings();
    if (!settings) return false;

    return this.saveSettings({
      ...settings,
      sessionTimeoutMinutes: minutes,
    });
  }

  /**
   * Update destructive operation protection setting
   */
  async updateDestructiveProtection(enabled: boolean): Promise<boolean> {
    const settings = await this.getSettings();
    if (!settings) return false;

    return this.saveSettings({
      ...settings,
      requireForDestructive: enabled,
    });
  }

  /**
   * Get the biometry type for display
   */
  getBiometryDisplayName(biometryType: BiometryType): string {
    switch (biometryType) {
      case 'faceId':
        return 'Face ID';
      case 'touchId':
        return 'Touch ID';
      case 'fingerprint':
        return 'Fingerprint';
      case 'iris':
        return 'Iris Scan';
      default:
        return 'Biometric';
    }
  }

  // ============================================================
  // Private Methods
  // ============================================================

  private async getPlugin(): Promise<BiometricPluginInterface | null> {
    if (this.biometricPlugin) return this.biometricPlugin;

    try {
      // Dynamic import to avoid SSR issues
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const capacitor = await import('@capacitor/core') as any;
      if (!capacitor.Capacitor?.isNativePlatform()) {
        return null;
      }

      // Dynamic import of biometric plugin
      const modulePath = '@capacitor-community/biometric-auth';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const biometricModule = (await import(/* webpackIgnore: true */ modulePath)) as any;
      this.biometricPlugin = biometricModule.BiometricAuth as BiometricPluginInterface;
      return this.biometricPlugin;
    } catch {
      // Plugin not available
      return null;
    }
  }

  private async getPreferencesPlugin(): Promise<PreferencesPluginInterface | null> {
    if (this.preferencesPlugin) return this.preferencesPlugin;

    // Create localStorage fallback for web
    const localStorageFallback: PreferencesPluginInterface = {
      get: async ({ key }: { key: string }) => ({
        value: typeof window !== 'undefined' ? localStorage.getItem(key) : null,
      }),
      set: async ({ key, value }: { key: string; value: string }) => {
        if (typeof window !== 'undefined') {
          localStorage.setItem(key, value);
        }
      },
      remove: async ({ key }: { key: string }) => {
        if (typeof window !== 'undefined') {
          localStorage.removeItem(key);
        }
      },
    };

    try {
      // Check if we're on a native platform first
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const capacitor = await import('@capacitor/core') as any;
      if (!capacitor.Capacitor?.isNativePlatform()) {
        // Use localStorage fallback for web
        this.preferencesPlugin = localStorageFallback;
        return this.preferencesPlugin;
      }

      // On native platform, use Capacitor Preferences
      const { Preferences } = await import('@capacitor/preferences');
      this.preferencesPlugin = Preferences as PreferencesPluginInterface;
      return this.preferencesPlugin;
    } catch {
      // Fallback to localStorage if anything fails
      this.preferencesPlugin = localStorageFallback;
      return this.preferencesPlugin;
    }
  }

  private async getLastAuthTime(): Promise<Date | null> {
    try {
      const prefs = await this.getPreferencesPlugin();
      if (!prefs) return null;

      const { value } = await prefs.get({ key: STORAGE_KEY_LAST_AUTH });
      if (!value) return null;

      return new Date(value);
    } catch {
      return null;
    }
  }

  private async updateLastAuthTime(time: Date): Promise<void> {
    try {
      const prefs = await this.getPreferencesPlugin();
      if (!prefs) return;

      await prefs.set({
        key: STORAGE_KEY_LAST_AUTH,
        value: time.toISOString(),
      });
    } catch {
      // Ignore errors
    }
  }

  private mapBiometryType(type: number | undefined): BiometryType {
    // BiometryType enum values from capacitor plugin
    // 0 = none, 1 = touchId, 2 = faceId, 3 = fingerprintAuthentication, 4 = iris
    switch (type) {
      case 1:
        return 'touchId';
      case 2:
        return 'faceId';
      case 3:
        return 'fingerprint';
      case 4:
        return 'iris';
      default:
        return 'none';
    }
  }

  private mapErrorCode(error: BiometricPluginError): BiometricErrorCode {
    const code = error?.code?.toLowerCase() || '';
    const message = error?.message?.toLowerCase() || '';

    if (code.includes('cancel') || message.includes('cancel')) {
      return 'user_cancelled';
    }
    if (code.includes('lockout') || message.includes('lockout')) {
      return 'lockout';
    }
    if (code.includes('not_available') || message.includes('not available')) {
      return 'not_available';
    }
    if (code.includes('not_enrolled') || message.includes('not enrolled')) {
      return 'not_enrolled';
    }
    if (code.includes('fallback') || message.includes('fallback')) {
      return 'fallback_requested';
    }
    if (code.includes('system') || message.includes('system')) {
      return 'system_cancelled';
    }

    return 'unknown';
  }

  private getErrorMessage(errorCode: BiometricErrorCode): string {
    switch (errorCode) {
      case 'not_available':
        return 'Biometric authentication is not available on this device.';
      case 'not_enrolled':
        return 'No biometrics enrolled. Please set up Face ID or Touch ID in your device settings.';
      case 'user_cancelled':
        return 'Authentication was cancelled.';
      case 'lockout':
        return 'Too many failed attempts. Please try again later or use your password.';
      case 'system_cancelled':
        return 'Authentication was cancelled by the system.';
      case 'fallback_requested':
        return 'Fallback to password requested.';
      default:
        return 'Authentication failed. Please try again.';
    }
  }
}

// ============================================================
// Type Definitions for Capacitor Plugin
// ============================================================

interface BiometricPluginInterface {
  checkBiometry(): Promise<{
    isAvailable: boolean;
    strongBiometryIsAvailable?: boolean;
    biometryType?: number;
    errorMessage?: string;
  }>;
  authenticate(options: {
    reason: string;
    title?: string;
    subtitle?: string;
    negativeButtonText?: string;
    allowDeviceCredential?: boolean;
  }): Promise<void>;
}

interface BiometricPluginError {
  code?: string;
  message?: string;
}

interface PreferencesPluginInterface {
  get(options: { key: string }): Promise<{ value: string | null }>;
  set(options: { key: string; value: string }): Promise<void>;
  remove(options: { key: string }): Promise<void>;
}

/**
 * Export singleton getter
 */
export function getBiometricScanner(): BiometricScanner {
  return BiometricScanner.getInstance();
}

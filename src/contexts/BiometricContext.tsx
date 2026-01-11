'use client';

/**
 * Biometric Authentication Context
 *
 * Provides biometric authentication state and actions throughout the app.
 * Handles app lock screen, session management, and protected operations.
 *
 * A1-004: Biometric authentication - Face ID / Touch ID for app access
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';
import {
  getBiometricScanner,
  type BiometricAvailability,
  type BiometricSettings,
  type BiometricAuthResult,
  type BiometryType,
} from '@/services/biometric';

interface BiometricContextValue {
  // Availability
  isAvailable: boolean;
  isEnrolled: boolean;
  biometryType: BiometryType;

  // Settings state
  isEnabled: boolean;
  settings: BiometricSettings | null;

  // Lock state
  isLocked: boolean;
  isAuthenticating: boolean;
  authError: string | null;

  // Loading state
  isLoading: boolean;

  // Actions
  checkAvailability: () => Promise<BiometricAvailability>;
  authenticate: (reason?: string) => Promise<BiometricAuthResult>;
  enableBiometric: (userId: string) => Promise<BiometricAuthResult>;
  disableBiometric: () => Promise<boolean>;
  unlock: () => Promise<BiometricAuthResult>;

  // Settings updates
  updateSessionTimeout: (minutes: number) => Promise<boolean>;
  updateDestructiveProtection: (enabled: boolean) => Promise<boolean>;

  // Protected operation helper
  requireBiometric: (reason: string) => Promise<BiometricAuthResult>;

  // Display helpers
  getBiometryDisplayName: () => string;
}

const BiometricContext = createContext<BiometricContextValue | null>(null);

interface BiometricProviderProps {
  children: React.ReactNode;
  userId?: string | null;
}

export function BiometricProvider({ children, userId }: BiometricProviderProps) {
  // Availability state
  const [isAvailable, setIsAvailable] = useState(false);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [biometryType, setBiometryType] = useState<BiometryType>('none');

  // Settings state
  const [isEnabled, setIsEnabled] = useState(false);
  const [settings, setSettings] = useState<BiometricSettings | null>(null);

  // Lock state
  const [isLocked, setIsLocked] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Loading state
  const [isLoading, setIsLoading] = useState(true);

  // Track app visibility for session timeout
  const lastActiveTime = useRef<number>(Date.now());
  const scanner = useRef(getBiometricScanner());

  // Initialize on mount
  useEffect(() => {
    const init = async () => {
      try {
        // Check biometric availability
        const availability = await scanner.current.checkAvailability();
        setIsAvailable(availability.isAvailable);
        setIsEnrolled(availability.isEnrolled);
        setBiometryType(availability.biometryType);

        // Load settings
        const savedSettings = await scanner.current.getSettings();
        if (savedSettings) {
          setSettings(savedSettings);
          setIsEnabled(savedSettings.enabled);

          // Check if user ID matches (settings are per-user)
          if (userId && savedSettings.userId === userId && savedSettings.enabled) {
            // Check if session is still valid
            const sessionValid = await scanner.current.isSessionValid();
            setIsLocked(!sessionValid);
          } else if (userId && savedSettings.userId !== userId) {
            // Different user, disable biometric
            setIsEnabled(false);
            setIsLocked(false);
          }
        }
      } catch {
        // Ignore initialization errors
      } finally {
        setIsLoading(false);
      }
    };

    init();
  }, [userId]);

  // Handle app visibility changes for session timeout
  useEffect(() => {
    if (!isEnabled || !userId) return;

    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible') {
        // App became visible, check session
        const elapsed = Date.now() - lastActiveTime.current;
        const timeoutMs = (settings?.sessionTimeoutMinutes || 15) * 60 * 1000;

        if (elapsed > timeoutMs) {
          setIsLocked(true);
        }
      } else {
        // App became hidden, record time
        lastActiveTime.current = Date.now();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isEnabled, userId, settings?.sessionTimeoutMinutes]);

  // Check availability
  const checkAvailability = useCallback(async () => {
    scanner.current.clearAvailabilityCache();
    const availability = await scanner.current.checkAvailability();
    setIsAvailable(availability.isAvailable);
    setIsEnrolled(availability.isEnrolled);
    setBiometryType(availability.biometryType);
    return availability;
  }, []);

  // Authenticate
  const authenticate = useCallback(async (reason?: string) => {
    setIsAuthenticating(true);
    setAuthError(null);

    try {
      const result = await scanner.current.authenticate(reason);

      if (!result.success && result.errorCode !== 'user_cancelled') {
        setAuthError(result.error || 'Authentication failed');
      }

      return result;
    } finally {
      setIsAuthenticating(false);
    }
  }, []);

  // Enable biometric
  const enableBiometric = useCallback(
    async (newUserId: string) => {
      setIsAuthenticating(true);
      setAuthError(null);

      try {
        const result = await scanner.current.enableBiometric(newUserId);

        if (result.success) {
          const newSettings = await scanner.current.getSettings();
          setSettings(newSettings);
          setIsEnabled(true);
          setIsLocked(false);
        } else {
          setAuthError(result.error || 'Failed to enable biometric');
        }

        return result;
      } finally {
        setIsAuthenticating(false);
      }
    },
    []
  );

  // Disable biometric
  const disableBiometric = useCallback(async () => {
    const success = await scanner.current.disableBiometric();
    if (success) {
      setIsEnabled(false);
      setSettings(null);
      setIsLocked(false);
    }
    return success;
  }, []);

  // Unlock (authenticate and unlock the app)
  const unlock = useCallback(async () => {
    const result = await authenticate('Unlock Possessions');

    if (result.success) {
      setIsLocked(false);
      lastActiveTime.current = Date.now();
    }

    return result;
  }, [authenticate]);

  // Update session timeout
  const updateSessionTimeout = useCallback(async (minutes: number) => {
    const success = await scanner.current.updateSessionTimeout(minutes);
    if (success) {
      const newSettings = await scanner.current.getSettings();
      setSettings(newSettings);
    }
    return success;
  }, []);

  // Update destructive protection
  const updateDestructiveProtection = useCallback(async (enabled: boolean) => {
    const success = await scanner.current.updateDestructiveProtection(enabled);
    if (success) {
      const newSettings = await scanner.current.getSettings();
      setSettings(newSettings);
    }
    return success;
  }, []);

  // Protected operation helper
  const requireBiometric = useCallback(
    async (reason: string): Promise<BiometricAuthResult> => {
      // If biometric is not enabled for destructive ops, allow
      if (!isEnabled || !settings?.requireForDestructive) {
        return { success: true };
      }

      return authenticate(reason);
    },
    [isEnabled, settings?.requireForDestructive, authenticate]
  );

  // Get display name
  const getBiometryDisplayName = useCallback(() => {
    return scanner.current.getBiometryDisplayName(biometryType);
  }, [biometryType]);

  const value: BiometricContextValue = {
    // Availability
    isAvailable,
    isEnrolled,
    biometryType,

    // Settings state
    isEnabled,
    settings,

    // Lock state
    isLocked,
    isAuthenticating,
    authError,

    // Loading state
    isLoading,

    // Actions
    checkAvailability,
    authenticate,
    enableBiometric,
    disableBiometric,
    unlock,

    // Settings updates
    updateSessionTimeout,
    updateDestructiveProtection,

    // Protected operation helper
    requireBiometric,

    // Display helpers
    getBiometryDisplayName,
  };

  return (
    <BiometricContext.Provider value={value}>
      {children}
    </BiometricContext.Provider>
  );
}

/**
 * Hook to access biometric context
 */
export function useBiometric(): BiometricContextValue {
  const context = useContext(BiometricContext);
  if (!context) {
    throw new Error('useBiometric must be used within a BiometricProvider');
  }
  return context;
}

/**
 * Hook for protected operations
 *
 * @example
 * ```tsx
 * const { protect, isProtecting } = useProtectedOperation();
 *
 * const handleDelete = async () => {
 *   const allowed = await protect('Confirm deletion');
 *   if (allowed) {
 *     // Proceed with delete
 *   }
 * };
 * ```
 */
export function useProtectedOperation() {
  const { requireBiometric, isEnabled, settings } = useBiometric();
  const [isProtecting, setIsProtecting] = useState(false);

  const protect = useCallback(
    async (reason: string): Promise<boolean> => {
      if (!isEnabled || !settings?.requireForDestructive) {
        return true;
      }

      setIsProtecting(true);
      try {
        const result = await requireBiometric(reason);
        return result.success;
      } finally {
        setIsProtecting(false);
      }
    },
    [isEnabled, settings?.requireForDestructive, requireBiometric]
  );

  return {
    protect,
    isProtecting,
    isProtectionEnabled: isEnabled && settings?.requireForDestructive,
  };
}

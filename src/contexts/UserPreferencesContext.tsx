'use client';

/**
 * User Preferences Context
 *
 * Provides user UI preferences throughout the app.
 * Stores preferences in localStorage for persistence.
 *
 * UX-SIMPLE-001: Hide complexity - Show advanced features only when needed
 *
 * Features:
 * - Power user mode toggle (shows all advanced features)
 * - Simplified mode for new users (progressive disclosure)
 * - Inventory size tracking for progressive feature reveal
 */

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
} from 'react';

const STORAGE_KEY = 'possessions-user-preferences';

interface UserPreferences {
  // Power user mode - when enabled, shows all features
  powerUserMode: boolean;
  // Tracks if user has explicitly set a preference
  hasSetPreference: boolean;
}

interface UserPreferencesContextValue {
  // Current preferences
  powerUserMode: boolean;

  // Whether user has explicitly chosen their mode
  hasSetPreference: boolean;

  // Actions
  enablePowerUserMode: () => void;
  disablePowerUserMode: () => void;
  togglePowerUserMode: () => void;

  // Progressive disclosure helpers
  shouldShowAdvancedFeatures: (inventorySize: number) => boolean;
}

const defaultPreferences: UserPreferences = {
  powerUserMode: false,
  hasSetPreference: false,
};

const UserPreferencesContext = createContext<UserPreferencesContextValue | null>(null);

interface UserPreferencesProviderProps {
  children: React.ReactNode;
}

// Helper to get initial preferences from localStorage
function getInitialPreferences(): UserPreferences {
  if (typeof window === 'undefined') return defaultPreferences;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        powerUserMode: parsed.powerUserMode ?? false,
        hasSetPreference: parsed.hasSetPreference ?? false,
      };
    }
  } catch {
    // localStorage not available or invalid JSON
  }
  return defaultPreferences;
}

// Helper to save preferences to localStorage
function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // localStorage not available
  }
}

export function UserPreferencesProvider({ children }: UserPreferencesProviderProps) {
  // Lazy initialization - getInitialPreferences runs once on mount (client-side)
  // This pattern is SSR-safe: returns defaults on server, reads localStorage on client
  const [preferences, setPreferences] = useState<UserPreferences>(getInitialPreferences);

  const enablePowerUserMode = useCallback(() => {
    setPreferences((prev) => {
      const updated = { ...prev, powerUserMode: true, hasSetPreference: true };
      savePreferences(updated);
      return updated;
    });
  }, []);

  const disablePowerUserMode = useCallback(() => {
    setPreferences((prev) => {
      const updated = { ...prev, powerUserMode: false, hasSetPreference: true };
      savePreferences(updated);
      return updated;
    });
  }, []);

  const togglePowerUserMode = useCallback(() => {
    setPreferences((prev) => {
      const updated = {
        ...prev,
        powerUserMode: !prev.powerUserMode,
        hasSetPreference: true,
      };
      savePreferences(updated);
      return updated;
    });
  }, []);

  /**
   * Progressive disclosure based on inventory size
   *
   * UX-SIMPLE-001: Auto-reveal advanced features as users grow their inventory
   *
   * Thresholds:
   * - 0-5 items: Simplified UI only
   * - 5-20 items: Some advanced features
   * - 20+ items: All features available
   *
   * Power user mode overrides this and shows everything.
   */
  const shouldShowAdvancedFeatures = useCallback(
    (inventorySize: number): boolean => {
      // Power user mode always shows advanced features
      if (preferences.powerUserMode) return true;

      // Progressive disclosure based on inventory size
      // Users with 20+ items have enough experience to benefit from advanced features
      return inventorySize >= 20;
    },
    [preferences.powerUserMode]
  );

  const value: UserPreferencesContextValue = {
    powerUserMode: preferences.powerUserMode,
    hasSetPreference: preferences.hasSetPreference,
    enablePowerUserMode,
    disablePowerUserMode,
    togglePowerUserMode,
    shouldShowAdvancedFeatures,
  };

  return (
    <UserPreferencesContext.Provider value={value}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

/**
 * Hook to access user preferences context
 */
export function useUserPreferences(): UserPreferencesContextValue {
  const context = useContext(UserPreferencesContext);
  if (!context) {
    throw new Error('useUserPreferences must be used within a UserPreferencesProvider');
  }
  return context;
}

/**
 * Simplified hook that just returns power user mode state
 */
export function usePowerUserMode(): boolean {
  const { powerUserMode } = useUserPreferences();
  return powerUserMode;
}

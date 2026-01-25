'use client';

/**
 * User Preferences Context
 *
 * Provides user UI preferences throughout the app.
 * Stores preferences in localStorage for persistence.
 *
 * UX-SIMPLE-001: Hide complexity - Show advanced features only when needed
 * UX-003: Dashboard simplification - Progressive disclosure based on inventory size
 *
 * Features:
 * - Power user mode toggle (shows all advanced features)
 * - Simplified mode for new users (progressive disclosure)
 * - Inventory size tracking for progressive feature reveal
 * - Dashboard density preference (auto/simple/standard/full)
 */

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
} from 'react';

const STORAGE_KEY = 'possessions-user-preferences';

/**
 * UX-003: Dashboard density levels
 * - auto: Automatically determined by inventory size
 * - simple: <10 items - Stats + Quick Actions + Recent Items only
 * - standard: 10-50 items - Add location breakdown and state badges
 * - full: 50+ items - Add categories, all insights, data quality
 */
export type DashboardDensity = 'auto' | 'simple' | 'standard' | 'full';

/**
 * UX-003: Thresholds for automatic dashboard density
 */
export const DASHBOARD_DENSITY_THRESHOLDS = {
  simple: 10,   // <10 items = simple view
  standard: 50, // 10-50 items = standard view
  // 50+ items = full view
} as const;

/**
 * UX-003: Calculate the appropriate dashboard density based on inventory size
 */
export function calculateDashboardDensity(itemCount: number): Exclude<DashboardDensity, 'auto'> {
  if (itemCount < DASHBOARD_DENSITY_THRESHOLDS.simple) {
    return 'simple';
  }
  if (itemCount < DASHBOARD_DENSITY_THRESHOLDS.standard) {
    return 'standard';
  }
  return 'full';
}

interface UserPreferences {
  // Power user mode - when enabled, shows all features
  powerUserMode: boolean;
  // Tracks if user has explicitly set a preference
  hasSetPreference: boolean;
  // UX-003: Dashboard density preference
  dashboardDensity: DashboardDensity;
}

interface UserPreferencesContextValue {
  // Current preferences
  powerUserMode: boolean;

  // Whether user has explicitly chosen their mode
  hasSetPreference: boolean;

  // UX-003: Dashboard density preference
  dashboardDensity: DashboardDensity;

  // Actions
  enablePowerUserMode: () => void;
  disablePowerUserMode: () => void;
  togglePowerUserMode: () => void;

  // UX-003: Dashboard density actions
  setDashboardDensity: (density: DashboardDensity) => void;
  getEffectiveDashboardDensity: (itemCount: number) => Exclude<DashboardDensity, 'auto'>;

  // Progressive disclosure helpers
  shouldShowAdvancedFeatures: (inventorySize: number) => boolean;
}

const defaultPreferences: UserPreferences = {
  powerUserMode: false,
  hasSetPreference: false,
  dashboardDensity: 'auto',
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
        dashboardDensity: parsed.dashboardDensity ?? 'auto',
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
   * UX-003: Set dashboard density preference
   */
  const setDashboardDensity = useCallback((density: DashboardDensity) => {
    setPreferences((prev) => {
      const updated = { ...prev, dashboardDensity: density };
      savePreferences(updated);
      return updated;
    });
  }, []);

  /**
   * UX-003: Get effective dashboard density based on preference and inventory size
   * If 'auto', calculates based on item count. Otherwise returns the explicit preference.
   */
  const getEffectiveDashboardDensity = useCallback(
    (itemCount: number): Exclude<DashboardDensity, 'auto'> => {
      if (preferences.dashboardDensity === 'auto') {
        return calculateDashboardDensity(itemCount);
      }
      return preferences.dashboardDensity;
    },
    [preferences.dashboardDensity]
  );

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
    dashboardDensity: preferences.dashboardDensity,
    enablePowerUserMode,
    disablePowerUserMode,
    togglePowerUserMode,
    setDashboardDensity,
    getEffectiveDashboardDensity,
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

/**
 * UX-003: Hook to get dashboard density preference and effective density
 */
export function useDashboardDensity() {
  const { dashboardDensity, setDashboardDensity, getEffectiveDashboardDensity } = useUserPreferences();
  return { dashboardDensity, setDashboardDensity, getEffectiveDashboardDensity };
}

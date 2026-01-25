'use client';

/**
 * Font Size Context
 *
 * Provides user-controlled font scaling throughout the app.
 * Respects browser/OS font size preferences when set to 'system'.
 *
 * A11-005: Text sizing options - User-controlled font scaling
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from 'react';

const STORAGE_KEY = 'possessions-font-size';

export type FontSizePreference = 'system' | 'small' | 'medium' | 'large' | 'x-large';

// Scale factors for each preference (relative to browser default of 1rem = 16px)
const FONT_SCALE_MAP: Record<Exclude<FontSizePreference, 'system'>, number> = {
  small: 0.875, // 14px base (87.5%)
  medium: 1, // 16px base (100%)
  large: 1.25, // 20px base (125%)
  'x-large': 1.5, // 24px base (150%)
};

interface FontSizeContextValue {
  // Current preference setting
  preference: FontSizePreference;

  // Computed scale factor (for display purposes)
  scaleFactor: number;

  // Human-readable label for current size
  currentSizeLabel: string;

  // Actions
  setPreference: (preference: FontSizePreference) => void;
}

const FontSizeContext = createContext<FontSizeContextValue | null>(null);

interface FontSizeProviderProps {
  children: React.ReactNode;
}

// Helper to get initial preference from localStorage
function getInitialPreference(): FontSizePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && ['system', 'small', 'medium', 'large', 'x-large'].includes(saved)) {
      return saved as FontSizePreference;
    }
  } catch {
    // localStorage not available
  }
  return 'system';
}

// Get human-readable labels
function getSizeLabel(preference: FontSizePreference): string {
  switch (preference) {
    case 'system':
      return 'System default';
    case 'small':
      return 'Small (87.5%)';
    case 'medium':
      return 'Medium (100%)';
    case 'large':
      return 'Large (125%)';
    case 'x-large':
      return 'Extra large (150%)';
  }
}

export function FontSizeProvider({ children }: FontSizeProviderProps) {
  // Track preference with lazy initialization
  const [preference, setPreferenceState] = useState<FontSizePreference>(getInitialPreference);

  // Calculate effective scale factor
  const scaleFactor = preference === 'system' ? 1 : FONT_SCALE_MAP[preference];

  // Apply CSS custom property to document root
  useEffect(() => {
    if (preference === 'system') {
      // Remove custom property to respect browser default
      document.documentElement.style.removeProperty('--font-scale');
      document.documentElement.removeAttribute('data-font-size');
    } else {
      // Set custom property for font scaling
      document.documentElement.style.setProperty('--font-scale', scaleFactor.toString());
      document.documentElement.setAttribute('data-font-size', preference);
    }
  }, [preference, scaleFactor]);

  // Set preference and persist
  const setPreference = useCallback((newPreference: FontSizePreference) => {
    setPreferenceState(newPreference);
    try {
      if (newPreference === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, newPreference);
      }
    } catch {
      // localStorage not available
    }
  }, []);

  const value: FontSizeContextValue = {
    preference,
    scaleFactor,
    currentSizeLabel: getSizeLabel(preference),
    setPreference,
  };

  return (
    <FontSizeContext.Provider value={value}>
      {children}
    </FontSizeContext.Provider>
  );
}

/**
 * Hook to access font size context
 */
export function useFontSize(): FontSizeContextValue {
  const context = useContext(FontSizeContext);
  if (!context) {
    throw new Error('useFontSize must be used within a FontSizeProvider');
  }
  return context;
}

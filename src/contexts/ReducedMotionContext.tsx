'use client';

/**
 * Reduced Motion Context
 *
 * Provides reduced motion state and manual override throughout the app.
 * Respects OS-level prefers-reduced-motion setting and allows user override.
 *
 * A11-006: Reduced motion mode - Respect prefers-reduced-motion
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useSyncExternalStore,
} from 'react';

const STORAGE_KEY = 'possessions-reduce-motion';

type ReducedMotionPreference = 'system' | 'reduce' | 'no-preference';

interface ReducedMotionContextValue {
  // Current effective state (considers both OS and manual preference)
  prefersReducedMotion: boolean;

  // Manual preference state
  preference: ReducedMotionPreference;

  // OS-level preference
  systemPrefersReducedMotion: boolean;

  // Actions
  setPreference: (preference: ReducedMotionPreference) => void;
}

const ReducedMotionContext = createContext<ReducedMotionContextValue | null>(null);

interface ReducedMotionProviderProps {
  children: React.ReactNode;
}

// Helper to get initial preference from localStorage
function getInitialPreference(): ReducedMotionPreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && ['system', 'reduce', 'no-preference'].includes(saved)) {
      return saved as ReducedMotionPreference;
    }
  } catch {
    // localStorage not available
  }
  return 'system';
}

// Subscribe to media query changes
function subscribeToMediaQuery(callback: () => void): () => void {
  const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  mediaQuery.addEventListener('change', callback);
  return () => mediaQuery.removeEventListener('change', callback);
}

// Get current media query value
function getMediaQuerySnapshot(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Server snapshot (default to false)
function getServerSnapshot(): boolean {
  return false;
}

export function ReducedMotionProvider({ children }: ReducedMotionProviderProps) {
  // Track OS-level preference using useSyncExternalStore for proper subscription
  const systemPrefersReducedMotion = useSyncExternalStore(
    subscribeToMediaQuery,
    getMediaQuerySnapshot,
    getServerSnapshot
  );

  // Track manual preference with lazy initialization
  const [preference, setPreferenceState] = useState<ReducedMotionPreference>(getInitialPreference);

  // Calculate effective preference
  const prefersReducedMotion =
    preference === 'reduce' ||
    (preference === 'system' && systemPrefersReducedMotion);

  // Apply data attribute to document for CSS to use
  useEffect(() => {
    // Only apply manual override via data attribute
    // OS preference is handled by CSS media query
    if (preference === 'reduce') {
      document.documentElement.setAttribute('data-reduce-motion', 'true');
    } else {
      document.documentElement.removeAttribute('data-reduce-motion');
    }
  }, [preference]);

  // Set preference and persist
  const setPreference = useCallback((newPreference: ReducedMotionPreference) => {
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

  const value: ReducedMotionContextValue = {
    prefersReducedMotion,
    preference,
    systemPrefersReducedMotion,
    setPreference,
  };

  return (
    <ReducedMotionContext.Provider value={value}>
      {children}
    </ReducedMotionContext.Provider>
  );
}

/**
 * Hook to access reduced motion context
 */
export function useReducedMotion(): ReducedMotionContextValue {
  const context = useContext(ReducedMotionContext);
  if (!context) {
    throw new Error('useReducedMotion must be used within a ReducedMotionProvider');
  }
  return context;
}

/**
 * Simplified hook that just returns whether reduced motion is preferred
 *
 * @example
 * ```tsx
 * const prefersReducedMotion = usePrefersReducedMotion();
 *
 * return (
 *   <div className={prefersReducedMotion ? 'static' : 'animate-spin'}>
 *     Loading...
 *   </div>
 * );
 * ```
 */
export function usePrefersReducedMotion(): boolean {
  const { prefersReducedMotion } = useReducedMotion();
  return prefersReducedMotion;
}

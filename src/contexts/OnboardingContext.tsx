'use client';

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  getActiveSession,
  hasCompletedOnboarding,
  markOnboardingCompleted,
  type OnboardingMetrics,
} from '@/lib/onboarding-performance';

/**
 * OnboardingContext
 *
 * ONBOARD-001: Context for tracking onboarding state across pages
 *
 * Provides:
 * - Active session tracking
 * - Whether user is in onboarding flow
 * - Function to mark onboarding as complete
 */

interface OnboardingContextValue {
  isOnboarding: boolean;
  session: OnboardingMetrics | null;
  completeOnboarding: () => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

// Helper to get initial state synchronously
function getInitialState(): { isOnboarding: boolean; session: OnboardingMetrics | null } {
  // Only check on client side
  if (typeof window === 'undefined') {
    return { isOnboarding: false, session: null };
  }

  const activeSession = getActiveSession();
  const hasCompleted = hasCompletedOnboarding();

  return {
    isOnboarding: !!activeSession && !hasCompleted,
    session: activeSession,
  };
}

export function OnboardingProvider({ children }: { children: ReactNode }) {
  // Initialize state lazily to avoid hydration mismatch
  const [state, setState] = useState(() => getInitialState());

  const completeOnboarding = useCallback(() => {
    markOnboardingCompleted();
    setState({ isOnboarding: false, session: null });
  }, []);

  useEffect(() => {
    // Poll for session changes (in case started on another page)
    const interval = setInterval(() => {
      const currentSession = getActiveSession();
      const completed = hasCompletedOnboarding();

      setState((prevState) => {
        const newIsOnboarding = !!currentSession && !completed;
        // Only update if there's a change
        if (prevState.isOnboarding !== newIsOnboarding || prevState.session !== currentSession) {
          return { isOnboarding: newIsOnboarding, session: currentSession };
        }
        return prevState;
      });
    }, 500);

    return () => clearInterval(interval);
  }, []);

  return (
    <OnboardingContext.Provider
      value={{
        isOnboarding: state.isOnboarding,
        session: state.session,
        completeOnboarding,
      }}
    >
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingContextValue {
  const context = useContext(OnboardingContext);
  if (!context) {
    // Return safe defaults if used outside provider
    return {
      isOnboarding: false,
      session: null,
      completeOnboarding: () => {},
    };
  }
  return context;
}

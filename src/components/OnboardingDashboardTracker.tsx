'use client';

import { useEffect } from 'react';
import {
  getActiveSession,
  markStepComplete,
  markStepStart,
} from '@/lib/onboarding-performance';

/**
 * OnboardingDashboardTracker
 *
 * ONBOARD-001: Track when user first loads the dashboard after signup
 *
 * This component tracks the dashboard_loaded step in the onboarding flow.
 * It's rendered as a client component within the server-rendered dashboard.
 */

interface OnboardingDashboardTrackerProps {
  /** Whether this is likely a new user (no items yet) */
  isNewUser: boolean;
}

export function OnboardingDashboardTracker({ isNewUser }: OnboardingDashboardTrackerProps) {
  useEffect(() => {
    const session = getActiveSession();

    // Only track if there's an active onboarding session
    if (!session) {
      return;
    }

    // Mark account_created complete and dashboard_loaded
    markStepComplete('account_created');
    markStepStart('dashboard_loaded');

    // If this is a new user, mark dashboard as loaded immediately
    // The next step will be tracked when they navigate to create building/item
    if (isNewUser) {
      // Dashboard loaded, user needs to create their first building or item
      markStepComplete('dashboard_loaded');
    }
  }, [isNewUser]);

  // This component renders nothing - it's just for tracking
  return null;
}

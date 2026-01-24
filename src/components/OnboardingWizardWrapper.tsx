'use client';

import { useState, useMemo } from 'react';
import { OnboardingWizard } from '@/components/OnboardingWizard';
import { hasCompletedOnboarding } from '@/lib/onboarding-performance';

interface OnboardingWizardWrapperProps {
  isNewUser: boolean;
  hasCompletedOnboardingDb: boolean;
}

/**
 * OnboardingWizardWrapper - Shows the onboarding wizard for new users
 *
 * UX-001: New users see wizard on first login (not raw dashboard)
 *
 * Checks both database and localStorage to determine if user needs onboarding.
 * Database is the source of truth, but localStorage provides faster check.
 */
export function OnboardingWizardWrapper({
  isNewUser,
  hasCompletedOnboardingDb,
}: OnboardingWizardWrapperProps) {
  // Compute initial state synchronously - only check localStorage on client
  const needsOnboarding = useMemo(() => {
    if (!isNewUser || hasCompletedOnboardingDb) {
      return false;
    }
    // Check localStorage only on client
    if (typeof window !== 'undefined') {
      return !hasCompletedOnboarding();
    }
    // On server, assume onboarding is needed if DB says so
    return true;
  }, [isNewUser, hasCompletedOnboardingDb]);

  const [showWizard, setShowWizard] = useState(needsOnboarding);

  if (!showWizard) {
    return null;
  }

  return (
    <OnboardingWizard
      onComplete={() => setShowWizard(false)}
      onSkip={() => setShowWizard(false)}
    />
  );
}

OnboardingWizardWrapper.displayName = 'OnboardingWizardWrapper';

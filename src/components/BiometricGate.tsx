'use client';

/**
 * Biometric Gate Component
 *
 * Wraps app content with biometric authentication protection.
 * Displays lock screen when session times out and biometric is enabled.
 *
 * A1-004: Biometric authentication - Face ID / Touch ID for app access
 */

import { BiometricProvider, useBiometric } from '@/contexts/BiometricContext';
import { BiometricLockScreen } from '@/components/BiometricLockScreen';

interface BiometricGateProps {
  children: React.ReactNode;
  userId?: string | null;
}

/**
 * BiometricGate wraps content with biometric provider and lock screen
 */
export function BiometricGate({ children, userId }: BiometricGateProps) {
  return (
    <BiometricProvider userId={userId}>
      <BiometricGateContent>{children}</BiometricGateContent>
    </BiometricProvider>
  );
}

/**
 * Inner component that consumes biometric context
 */
function BiometricGateContent({ children }: { children: React.ReactNode }) {
  const { isLocked, isLoading } = useBiometric();

  // While loading, show content (biometric check happens async)
  if (isLoading) {
    return <>{children}</>;
  }

  // If locked, show lock screen over content
  return (
    <>
      {children}
      {isLocked && <BiometricLockScreen />}
    </>
  );
}

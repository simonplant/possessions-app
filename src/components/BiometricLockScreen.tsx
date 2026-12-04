'use client';

/**
 * Biometric Lock Screen Component
 *
 * Displays a full-screen lock overlay when biometric authentication is required.
 * Shows Face ID / Touch ID prompt and provides fallback to password.
 *
 * A1-004: Biometric authentication - Face ID / Touch ID for app access
 */

import { useState, useEffect, useEffectEvent, useCallback } from 'react';
import { Fingerprint, Lock, Loader2, AlertTriangle, KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useBiometric } from '@/contexts/BiometricContext';
import { signIn } from 'next-auth/react';

interface BiometricLockScreenProps {
  /** Callback when password fallback is used */
  onPasswordFallback?: () => void;
}

export function BiometricLockScreen({ onPasswordFallback }: BiometricLockScreenProps) {
  const { isLocked, isAuthenticating, authError, unlock, getBiometryDisplayName, settings } =
    useBiometric();

  const [showPasswordFallback, setShowPasswordFallback] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);
  const [attemptCount, setAttemptCount] = useState(0);

  const biometryName = getBiometryDisplayName();

  const handleUnlock = useCallback(async () => {
    const result = await unlock();
    if (!result.success) {
      // Update attempt count and check if we should show password fallback
      setAttemptCount((prev) => {
        const newCount = prev + 1;
        // After 3 failed attempts, show password fallback
        if (newCount >= 3 || result.errorCode === 'fallback_requested') {
          setShowPasswordFallback(true);
        }
        return newCount;
      });

      // Also handle fallback_requested immediately (before state updates)
      if (result.errorCode === 'fallback_requested') {
        setShowPasswordFallback(true);
      }
    }
  }, [unlock]);

  // Auto-prompt reads current auth state without re-arming on its changes
  const shouldAutoPrompt = useEffectEvent(() => !isAuthenticating && !showPasswordFallback);
  const autoPrompt = useEffectEvent(() => {
    handleUnlock();
  });

  // Auto-prompt for biometric when locked
  useEffect(() => {
    if (isLocked && shouldAutoPrompt()) {
      // Small delay to allow UI to render
      const timer = setTimeout(autoPrompt, 500);
      return () => clearTimeout(timer);
    }
  }, [isLocked]);

  const fallbackUserId = settings?.userId;
  const handlePasswordSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!password || isVerifyingPassword) return;

      setIsVerifyingPassword(true);
      setPasswordError(null);

      try {
        // Use NextAuth to verify credentials
        const result = await signIn('credentials', {
          email: fallbackUserId, // userId is typically email
          password,
          redirect: false,
        });

        if (result?.error) {
          setPasswordError('Incorrect password. Please try again.');
        } else if (result?.ok) {
          // Password verified, unlock
          onPasswordFallback?.();
          // Reset lock state by reloading
          window.location.reload();
        }
      } catch {
        setPasswordError('An error occurred. Please try again.');
      } finally {
        setIsVerifyingPassword(false);
      }
    },
    [password, isVerifyingPassword, fallbackUserId, onPasswordFallback]
  );

  // Don't render if not locked
  if (!isLocked) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-background flex flex-col items-center justify-center p-6"
      role="dialog"
      aria-modal="true"
      aria-label="App locked"
    >
      {/* Logo/Icon */}
      <div className="mb-8">
        <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
          <Lock className="h-10 w-10 text-primary" />
        </div>
      </div>

      {/* Title */}
      <h1 className="text-2xl font-bold tracking-tight mb-2">App Locked</h1>
      <p className="text-muted-foreground text-center mb-8 max-w-sm">
        {showPasswordFallback
          ? 'Enter your password to unlock'
          : `Use ${biometryName} to unlock Possessions`}
      </p>

      {/* Password fallback form */}
      {showPasswordFallback ? (
        <form onSubmit={handlePasswordSubmit} className="w-full max-w-sm space-y-4">
          <div className="space-y-2">
            <Input
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setPasswordError(null);
              }}
              placeholder="Password"
              className="min-h-[44px]"
              autoFocus
              autoComplete="current-password"
              aria-label="Password"
              disabled={isVerifyingPassword}
            />

            {passwordError && (
              <p className="text-sm text-destructive" role="alert">
                {passwordError}
              </p>
            )}
          </div>

          <Button
            type="submit"
            className="w-full min-h-[44px]"
            disabled={!password || isVerifyingPassword}
          >
            {isVerifyingPassword ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Verifying...
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4 mr-2" />
                Unlock
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            className="w-full min-h-[44px]"
            onClick={() => {
              setShowPasswordFallback(false);
              setPassword('');
              setPasswordError(null);
              setAttemptCount(0);
            }}
          >
            <Fingerprint className="h-4 w-4 mr-2" />
            Try {biometryName} again
          </Button>
        </form>
      ) : (
        <div className="space-y-4 w-full max-w-sm">
          {/* Biometric prompt */}
          <Button
            onClick={handleUnlock}
            disabled={isAuthenticating}
            className="w-full min-h-[56px]"
            size="lg"
            aria-label={`Unlock with ${biometryName}`}
          >
            {isAuthenticating ? (
              <>
                <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                Authenticating...
              </>
            ) : (
              <>
                <Fingerprint className="h-5 w-5 mr-2" />
                Unlock with {biometryName}
              </>
            )}
          </Button>

          {/* Error message */}
          {authError && (
            <div
              className="flex items-start gap-3 p-3 bg-destructive/10 rounded-lg"
              role="alert"
              aria-live="polite"
            >
              <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-destructive">{authError}</p>
                {attemptCount >= 2 && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Having trouble? Try using your password instead.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Password fallback link */}
          <Button
            variant="ghost"
            className="w-full min-h-[44px]"
            onClick={() => setShowPasswordFallback(true)}
          >
            <KeyRound className="h-4 w-4 mr-2" />
            Use password instead
          </Button>
        </div>
      )}

      {/* Attempt counter (for accessibility) */}
      <p className="sr-only" aria-live="polite">
        {attemptCount > 0 && `Authentication attempt ${attemptCount} of 3`}
      </p>
    </div>
  );
}

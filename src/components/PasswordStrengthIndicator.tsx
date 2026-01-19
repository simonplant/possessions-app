'use client';

import React, { useMemo } from 'react';
import {
  validatePassword,
  getStrengthLabel,
  getStrengthColor,
  getStrengthTextColor,
} from '@/lib/password-validation';

interface PasswordStrengthIndicatorProps {
  password: string;
  showRequirements?: boolean;
}

export const PasswordStrengthIndicator = React.memo(function PasswordStrengthIndicator({
  password,
  showRequirements = true,
}: PasswordStrengthIndicatorProps) {
  const validation = useMemo(() => {
    if (!password) {
      return null;
    }
    return validatePassword(password);
  }, [password]);

  if (!password || !validation) {
    return (
      <div className="mt-2 space-y-2">
        <p className="text-sm text-muted-foreground">
          Must be at least 12 characters, or 8+ with uppercase, lowercase, number, and special
          character
        </p>
      </div>
    );
  }

  const { score, errors, suggestions } = validation;
  const strengthLabel = getStrengthLabel(score);
  const strengthColor = getStrengthColor(score);
  const textColor = getStrengthTextColor(score);

  return (
    <div className="mt-2 space-y-2">
      {/* Strength bar */}
      <div className="flex items-center gap-2">
        <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${strengthColor}`}
            style={{ width: `${((score + 1) / 5) * 100}%` }}
          />
        </div>
        <span className={`text-sm font-medium ${textColor}`}>{strengthLabel}</span>
      </div>

      {/* Errors */}
      {errors.length > 0 && (
        <ul className="text-sm text-destructive space-y-1">
          {errors.map((error, index) => (
            <li key={index}>{error}</li>
          ))}
        </ul>
      )}

      {/* Suggestions */}
      {showRequirements && suggestions.length > 0 && errors.length === 0 && (
        <ul className="text-sm text-muted-foreground space-y-1">
          {suggestions.slice(0, 2).map((suggestion, index) => (
            <li key={index}>{suggestion}</li>
          ))}
        </ul>
      )}
    </div>
  );
});

PasswordStrengthIndicator.displayName = 'PasswordStrengthIndicator';

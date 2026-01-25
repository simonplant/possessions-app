'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  getActiveSession,
  getElapsedTime,
  getCurrentStepInfo,
  formatDuration,
  getStepDisplayName,
  isDevelopmentMode,
  ONBOARDING_TARGET_MS,
  type OnboardingStep,
} from '@/lib/onboarding-performance';

interface TimingState {
  isVisible: boolean;
  elapsedTime: number;
  currentStep: OnboardingStep | null;
  stepDuration: number;
}

// Get initial state synchronously to avoid the lint error
function getInitialTimingState(): TimingState {
  if (typeof window === 'undefined' || !isDevelopmentMode()) {
    return {
      isVisible: false,
      elapsedTime: 0,
      currentStep: null,
      stepDuration: 0,
    };
  }

  const session = getActiveSession();
  if (!session) {
    return {
      isVisible: false,
      elapsedTime: 0,
      currentStep: null,
      stepDuration: 0,
    };
  }

  const stepInfo = getCurrentStepInfo();
  return {
    isVisible: true,
    elapsedTime: getElapsedTime(),
    currentStep: stepInfo?.step || null,
    stepDuration: stepInfo?.durationMs || 0,
  };
}

/**
 * OnboardingTimingOverlay
 *
 * ONBOARD-001: Development mode timing overlay
 *
 * Displays real-time onboarding timing information in development mode.
 * Shows:
 * - Current step name
 * - Time spent on current step
 * - Total elapsed time
 * - Target time remaining
 * - Warning when exceeding target
 */
export function OnboardingTimingOverlay() {
  const [state, setState] = useState<TimingState>(() => getInitialTimingState());
  const [isCollapsed, setIsCollapsed] = useState(false);

  const updateTiming = useCallback(() => {
    if (!isDevelopmentMode()) {
      return;
    }

    const session = getActiveSession();

    setState((prevState) => {
      if (!session) {
        if (prevState.isVisible) {
          return { ...prevState, isVisible: false };
        }
        return prevState;
      }

      const stepInfo = getCurrentStepInfo();
      return {
        isVisible: true,
        elapsedTime: getElapsedTime(),
        currentStep: stepInfo?.step || null,
        stepDuration: stepInfo?.durationMs || 0,
      };
    });
  }, []);

  useEffect(() => {
    // Only run in development mode
    if (!isDevelopmentMode()) {
      return;
    }

    // Update timing every 100ms for smooth display
    const interval = setInterval(updateTiming, 100);

    return () => clearInterval(interval);
  }, [updateTiming]);

  // Don't render if not visible or not in dev mode
  if (!state.isVisible || !isDevelopmentMode()) {
    return null;
  }

  const { elapsedTime, currentStep, stepDuration } = state;
  const isOverTarget = elapsedTime > ONBOARDING_TARGET_MS;
  const remainingTime = Math.max(0, ONBOARDING_TARGET_MS - elapsedTime);
  const progressPercent = Math.min(100, (elapsedTime / ONBOARDING_TARGET_MS) * 100);

  // Expected time per step (~20s each for 9 steps)
  const expectedStepTime = ONBOARDING_TARGET_MS / 9;
  const isStepSlow = stepDuration > expectedStepTime;

  if (isCollapsed) {
    return (
      <button
        onClick={() => setIsCollapsed(false)}
        className="fixed bottom-4 right-4 z-50 bg-gray-900 text-white px-3 py-2 rounded-lg shadow-lg text-xs font-mono opacity-80 hover:opacity-100 transition-opacity"
        aria-label="Expand onboarding timing overlay"
      >
        {formatDuration(elapsedTime)} {isOverTarget && '!'}
      </button>
    );
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-50 bg-gray-900 text-white p-4 rounded-lg shadow-lg w-72 font-mono text-xs"
      role="status"
      aria-label="Onboarding timing overlay"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-muted-foreground uppercase tracking-wider text-[0.625rem]">
          Onboarding Timer
        </span>
        <button
          onClick={() => setIsCollapsed(true)}
          className="text-muted-foreground hover:text-white transition-colors"
          aria-label="Collapse overlay"
        >
          &minus;
        </button>
      </div>

      {/* Current Step */}
      {currentStep && (
        <div className="mb-3">
          <div className="text-muted-foreground text-[0.625rem] mb-1">Current Step</div>
          <div className="flex items-center justify-between">
            <span className="text-blue-400">{getStepDisplayName(currentStep)}</span>
            <span className={isStepSlow ? 'text-yellow-400' : 'text-muted-foreground/50'}>
              {formatDuration(stepDuration)}
              {isStepSlow && ' !'}
            </span>
          </div>
        </div>
      )}

      {/* Progress Bar */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1">
          <span className="text-muted-foreground text-[0.625rem]">Progress</span>
          <span className="text-[0.625rem] text-muted-foreground">{progressPercent.toFixed(0)}%</span>
        </div>
        <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-100 ${
              isOverTarget ? 'bg-red-500' : progressPercent > 80 ? 'bg-yellow-500' : 'bg-green-500'
            }`}
            style={{ width: `${Math.min(100, progressPercent)}%` }}
          />
        </div>
      </div>

      {/* Time Stats */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="text-muted-foreground text-[0.625rem]">Elapsed</div>
          <div className={`text-lg ${isOverTarget ? 'text-red-400' : 'text-white'}`}>
            {formatDuration(elapsedTime)}
          </div>
        </div>
        <div>
          <div className="text-muted-foreground text-[0.625rem]">
            {isOverTarget ? 'Over by' : 'Remaining'}
          </div>
          <div
            className={`text-lg ${
              isOverTarget ? 'text-red-400' : remainingTime < 30000 ? 'text-yellow-400' : 'text-green-400'
            }`}
          >
            {isOverTarget
              ? `+${formatDuration(elapsedTime - ONBOARDING_TARGET_MS)}`
              : formatDuration(remainingTime)}
          </div>
        </div>
      </div>

      {/* Target Info */}
      <div className="mt-3 pt-3 border-t border-gray-700">
        <div className="text-muted-foreground text-[0.625rem]">
          Target: {formatDuration(ONBOARDING_TARGET_MS)} (3 min)
        </div>
      </div>

      {/* Warning Banner */}
      {isOverTarget && (
        <div className="mt-2 bg-red-900/50 text-red-300 px-2 py-1 rounded text-[0.625rem]">
          Target exceeded! Review step durations.
        </div>
      )}
    </div>
  );
}

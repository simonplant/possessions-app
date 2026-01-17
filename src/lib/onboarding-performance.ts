/**
 * Onboarding Performance Utilities
 *
 * ONBOARD-001: Onboarding timing validation - Track and optimize first-run experience
 *
 * Features:
 * - Track timing for each onboarding step
 * - Monitor cumulative time to first item saved
 * - Log drop-off points in onboarding funnel
 * - Target: <180 seconds (3 minutes) for first item saved
 * - Development mode timing overlay
 */

/** Target time for completing onboarding (3 minutes in milliseconds) */
export const ONBOARDING_TARGET_MS = 180_000;

/** Onboarding step identifiers */
export type OnboardingStep =
  | 'app_open'
  | 'privacy_screen'
  | 'signup_form'
  | 'account_created'
  | 'dashboard_loaded'
  | 'building_started'
  | 'building_created'
  | 'item_started'
  | 'item_saved';

/** Drop-off event types */
export type DropOffEvent =
  | 'privacy_declined'
  | 'signup_abandoned'
  | 'building_abandoned'
  | 'item_abandoned'
  | 'session_timeout'
  | 'navigation_away';

/** Step timing record */
export interface StepTiming {
  step: OnboardingStep;
  startedAt: number;
  completedAt?: number;
  durationMs?: number;
}

/** Drop-off record */
export interface DropOffRecord {
  event: DropOffEvent;
  lastStep: OnboardingStep;
  timestamp: number;
  elapsedMs: number;
}

/** Complete onboarding metrics */
export interface OnboardingMetrics {
  sessionId: string;
  startedAt: number;
  completedAt?: number;
  totalDurationMs?: number;
  steps: StepTiming[];
  dropOff?: DropOffRecord;
  isComplete: boolean;
  metTarget: boolean;
  stepsExceedingTarget: OnboardingStep[];
}

/** Statistics from stored metrics */
export interface OnboardingStats {
  totalSessions: number;
  completedSessions: number;
  completionRate: number;
  avgDurationMs: number;
  medianDurationMs: number;
  p95DurationMs: number;
  underTargetRate: number;
  dropOffsByStep: Record<OnboardingStep, number>;
  avgStepDurations: Record<OnboardingStep, number>;
}

// Storage for metrics
const metricsStorage: OnboardingMetrics[] = [];
const MAX_STORED_METRICS = 100;

// Active session tracking
let activeSession: OnboardingMetrics | null = null;

/**
 * Generate a unique session ID
 */
function generateSessionId(): string {
  return `onb_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Start a new onboarding session
 * Call this when the app first opens for a new user
 */
export function startOnboardingSession(): OnboardingMetrics {
  const session: OnboardingMetrics = {
    sessionId: generateSessionId(),
    startedAt: Date.now(),
    steps: [],
    isComplete: false,
    metTarget: false,
    stepsExceedingTarget: [],
  };

  activeSession = session;
  markStepStart('app_open');

  return session;
}

/**
 * Get the current active onboarding session
 */
export function getActiveSession(): OnboardingMetrics | null {
  return activeSession;
}

/**
 * Mark the start of an onboarding step
 */
export function markStepStart(step: OnboardingStep): void {
  if (!activeSession) {
    return;
  }

  // Complete the previous step if there is one
  const currentStep = activeSession.steps[activeSession.steps.length - 1];
  if (currentStep && !currentStep.completedAt) {
    markStepComplete(currentStep.step);
  }

  // Start the new step
  activeSession.steps.push({
    step,
    startedAt: Date.now(),
  });
}

/**
 * Mark the completion of an onboarding step
 */
export function markStepComplete(step: OnboardingStep): void {
  if (!activeSession) {
    return;
  }

  const stepTiming = activeSession.steps.find((s) => s.step === step && !s.completedAt);
  if (stepTiming) {
    stepTiming.completedAt = Date.now();
    stepTiming.durationMs = stepTiming.completedAt - stepTiming.startedAt;

    // Check if this step exceeded expected time (target divided by expected steps)
    // With ~9 steps, each step should take ~20 seconds on average
    const expectedStepTimeMs = ONBOARDING_TARGET_MS / 9;
    if (stepTiming.durationMs > expectedStepTimeMs * 2) {
      activeSession.stepsExceedingTarget.push(step);
    }
  }

  // Check if onboarding is complete
  if (step === 'item_saved') {
    completeOnboarding();
  }
}

/**
 * Log a drop-off event when user abandons onboarding
 */
export function logDropOff(event: DropOffEvent): void {
  if (!activeSession) {
    return;
  }

  const lastStep = activeSession.steps[activeSession.steps.length - 1];

  activeSession.dropOff = {
    event,
    lastStep: lastStep?.step || 'app_open',
    timestamp: Date.now(),
    elapsedMs: Date.now() - activeSession.startedAt,
  };

  // Store and clear the session
  storeMetrics(activeSession);
  activeSession = null;
}

/**
 * Complete the onboarding session (called when first item is saved)
 */
function completeOnboarding(): void {
  if (!activeSession) {
    return;
  }

  activeSession.completedAt = Date.now();
  activeSession.totalDurationMs = activeSession.completedAt - activeSession.startedAt;
  activeSession.isComplete = true;
  activeSession.metTarget = activeSession.totalDurationMs <= ONBOARDING_TARGET_MS;

  // Store and clear the session
  storeMetrics(activeSession);
  activeSession = null;
}

/**
 * Store metrics for later analysis
 */
export function storeMetrics(metrics: OnboardingMetrics): void {
  metricsStorage.push({ ...metrics });

  // Keep only recent metrics
  if (metricsStorage.length > MAX_STORED_METRICS) {
    metricsStorage.shift();
  }

  // Also persist to localStorage for cross-session analytics
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('onboarding_metrics');
      const existing: OnboardingMetrics[] = stored ? JSON.parse(stored) : [];
      existing.push(metrics);

      // Keep last 50 in localStorage
      const trimmed = existing.slice(-50);
      localStorage.setItem('onboarding_metrics', JSON.stringify(trimmed));
    } catch {
      // localStorage not available or quota exceeded
    }
  }
}

/**
 * Get stored metrics from localStorage
 */
export function getStoredMetrics(): OnboardingMetrics[] {
  if (typeof window === 'undefined') {
    return [...metricsStorage];
  }

  try {
    const stored = localStorage.getItem('onboarding_metrics');
    const persisted: OnboardingMetrics[] = stored ? JSON.parse(stored) : [];
    // Merge with in-memory storage, avoiding duplicates
    const sessionIds = new Set(metricsStorage.map((m) => m.sessionId));
    const unique = persisted.filter((m) => !sessionIds.has(m.sessionId));
    return [...metricsStorage, ...unique];
  } catch {
    return [...metricsStorage];
  }
}

/**
 * Get onboarding performance statistics
 */
export function getOnboardingStats(): OnboardingStats {
  const allMetrics = getStoredMetrics();

  if (allMetrics.length === 0) {
    return {
      totalSessions: 0,
      completedSessions: 0,
      completionRate: 0,
      avgDurationMs: 0,
      medianDurationMs: 0,
      p95DurationMs: 0,
      underTargetRate: 0,
      dropOffsByStep: {} as Record<OnboardingStep, number>,
      avgStepDurations: {} as Record<OnboardingStep, number>,
    };
  }

  const completedMetrics = allMetrics.filter((m) => m.isComplete);
  const durations = completedMetrics
    .map((m) => m.totalDurationMs || 0)
    .filter((d) => d > 0)
    .sort((a, b) => a - b);

  // Calculate drop-offs by step
  const dropOffsByStep: Record<OnboardingStep, number> = {} as Record<OnboardingStep, number>;
  allMetrics.forEach((m) => {
    if (m.dropOff) {
      const step = m.dropOff.lastStep;
      dropOffsByStep[step] = (dropOffsByStep[step] || 0) + 1;
    }
  });

  // Calculate average step durations
  const stepDurations: Record<OnboardingStep, number[]> = {} as Record<OnboardingStep, number[]>;
  allMetrics.forEach((m) => {
    m.steps.forEach((s) => {
      if (s.durationMs) {
        if (!stepDurations[s.step]) {
          stepDurations[s.step] = [];
        }
        stepDurations[s.step].push(s.durationMs);
      }
    });
  });

  const avgStepDurations: Record<OnboardingStep, number> = {} as Record<OnboardingStep, number>;
  Object.entries(stepDurations).forEach(([step, durs]) => {
    avgStepDurations[step as OnboardingStep] = durs.reduce((a, b) => a + b, 0) / durs.length;
  });

  const p95Index = Math.floor(durations.length * 0.95);
  const medianIndex = Math.floor(durations.length * 0.5);
  const underTarget = completedMetrics.filter((m) => m.metTarget).length;

  return {
    totalSessions: allMetrics.length,
    completedSessions: completedMetrics.length,
    completionRate:
      allMetrics.length > 0 ? (completedMetrics.length / allMetrics.length) * 100 : 0,
    avgDurationMs:
      durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0,
    medianDurationMs: durations[medianIndex] || 0,
    p95DurationMs: durations[p95Index] || durations[durations.length - 1] || 0,
    underTargetRate:
      completedMetrics.length > 0 ? (underTarget / completedMetrics.length) * 100 : 0,
    dropOffsByStep,
    avgStepDurations,
  };
}

/**
 * Get elapsed time for the current session
 */
export function getElapsedTime(): number {
  if (!activeSession) {
    return 0;
  }
  return Date.now() - activeSession.startedAt;
}

/**
 * Get current step info for the active session
 */
export function getCurrentStepInfo(): { step: OnboardingStep; durationMs: number } | null {
  if (!activeSession || activeSession.steps.length === 0) {
    return null;
  }

  const currentStep = activeSession.steps[activeSession.steps.length - 1];
  return {
    step: currentStep.step,
    durationMs: Date.now() - currentStep.startedAt,
  };
}

/**
 * Check if we're in development mode
 */
export function isDevelopmentMode(): boolean {
  return process.env.NODE_ENV === 'development';
}

/**
 * Format milliseconds as human-readable time
 */
export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (minutes > 0) {
    return `${minutes}m ${remainingSeconds}s`;
  }
  return `${seconds}s`;
}

/**
 * Get step display name
 */
export function getStepDisplayName(step: OnboardingStep): string {
  const names: Record<OnboardingStep, string> = {
    app_open: 'App Opened',
    privacy_screen: 'Privacy Screen',
    signup_form: 'Sign Up Form',
    account_created: 'Account Created',
    dashboard_loaded: 'Dashboard Loaded',
    building_started: 'Building Setup Started',
    building_created: 'Building Created',
    item_started: 'Item Entry Started',
    item_saved: 'First Item Saved',
  };
  return names[step] || step;
}

/**
 * Clear all stored metrics (for testing)
 */
export function clearMetrics(): void {
  metricsStorage.length = 0;
  activeSession = null;

  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('onboarding_metrics');
    } catch {
      // localStorage not available
    }
  }
}

/**
 * Check if user has completed onboarding before
 * Used to determine if timing should be tracked
 */
export function hasCompletedOnboarding(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    return localStorage.getItem('onboarding_completed') === 'true';
  } catch {
    return false;
  }
}

/**
 * Mark onboarding as completed (prevents future tracking)
 */
export function markOnboardingCompleted(): void {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('onboarding_completed', 'true');
    } catch {
      // localStorage not available
    }
  }
}

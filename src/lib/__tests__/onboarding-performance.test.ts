/**
 * @jest-environment jsdom
 */
import {
  startOnboardingSession,
  getActiveSession,
  markStepStart,
  markStepComplete,
  logDropOff,
  storeMetrics,
  getStoredMetrics,
  getOnboardingStats,
  getElapsedTime,
  getCurrentStepInfo,
  formatDuration,
  getStepDisplayName,
  clearMetrics,
  hasCompletedOnboarding,
  markOnboardingCompleted,
  ONBOARDING_TARGET_MS,
  type OnboardingMetrics,
} from '../onboarding-performance';

describe('onboarding-performance', () => {
  beforeEach(() => {
    // Clear all metrics and state before each test
    clearMetrics();
    localStorage.clear();
  });

  describe('startOnboardingSession', () => {
    it('creates a new session with unique ID', () => {
      const session = startOnboardingSession();

      expect(session.sessionId).toMatch(/^onb_\d+_[a-z0-9]+$/);
      expect(session.startedAt).toBeLessThanOrEqual(Date.now());
      expect(session.isComplete).toBe(false);
      expect(session.metTarget).toBe(false);
      expect(session.steps).toHaveLength(1);
      expect(session.steps[0].step).toBe('app_open');
    });

    it('sets the session as active', () => {
      startOnboardingSession();
      const active = getActiveSession();

      expect(active).not.toBeNull();
      expect(active?.steps[0].step).toBe('app_open');
    });
  });

  describe('markStepStart and markStepComplete', () => {
    it('adds a new step when marking start', () => {
      startOnboardingSession();
      markStepStart('privacy_screen');

      const session = getActiveSession();
      expect(session?.steps).toHaveLength(2);
      expect(session?.steps[1].step).toBe('privacy_screen');
      expect(session?.steps[1].startedAt).toBeGreaterThan(0);
    });

    it('completes previous step when starting new step', () => {
      startOnboardingSession();
      markStepStart('privacy_screen');

      const session = getActiveSession();
      // app_open should now be completed
      expect(session?.steps[0].completedAt).toBeDefined();
      expect(session?.steps[0].durationMs).toBeGreaterThanOrEqual(0);
    });

    it('marks step complete with duration', async () => {
      startOnboardingSession();

      // Wait a bit to get measurable duration
      await new Promise((resolve) => setTimeout(resolve, 10));

      markStepComplete('app_open');

      const session = getActiveSession();
      expect(session?.steps[0].completedAt).toBeDefined();
      expect(session?.steps[0].durationMs).toBeGreaterThanOrEqual(5);
    });

    it('flags steps that exceed target time', () => {
      startOnboardingSession();

      // Manually set a long duration to trigger the flag
      const session = getActiveSession();
      if (session) {
        session.steps[0].startedAt = Date.now() - 50000; // 50 seconds ago
        markStepComplete('app_open');

        expect(session.stepsExceedingTarget).toContain('app_open');
      }
    });

    it('does nothing when no active session', () => {
      // No session started
      markStepStart('privacy_screen');
      markStepComplete('privacy_screen');

      expect(getActiveSession()).toBeNull();
    });
  });

  describe('logDropOff', () => {
    it('records drop-off event with last step', () => {
      startOnboardingSession();
      markStepStart('privacy_screen');
      logDropOff('privacy_declined');

      // Session should be stored and cleared
      expect(getActiveSession()).toBeNull();

      const metrics = getStoredMetrics();
      expect(metrics.length).toBeGreaterThan(0);

      const lastMetric = metrics[metrics.length - 1];
      expect(lastMetric.dropOff?.event).toBe('privacy_declined');
      expect(lastMetric.dropOff?.lastStep).toBe('privacy_screen');
    });

    it('calculates elapsed time at drop-off', () => {
      startOnboardingSession();
      logDropOff('session_timeout');

      const metrics = getStoredMetrics();
      const lastMetric = metrics[metrics.length - 1];
      expect(lastMetric.dropOff?.elapsedMs).toBeGreaterThanOrEqual(0);
    });
  });

  describe('onboarding completion', () => {
    it('marks session complete when item_saved step completes', () => {
      startOnboardingSession();
      markStepComplete('app_open');
      markStepStart('privacy_screen');
      markStepComplete('privacy_screen');
      markStepStart('signup_form');
      markStepComplete('signup_form');
      markStepStart('item_saved');
      markStepComplete('item_saved');

      // Session should be stored and cleared
      expect(getActiveSession()).toBeNull();

      const metrics = getStoredMetrics();
      const lastMetric = metrics[metrics.length - 1];
      expect(lastMetric.isComplete).toBe(true);
      // totalDurationMs can be 0 if test runs very fast, so just check it's defined
      expect(lastMetric.totalDurationMs).toBeDefined();
      expect(lastMetric.totalDurationMs).toBeGreaterThanOrEqual(0);
    });

    it('calculates metTarget correctly', () => {
      startOnboardingSession();
      markStepStart('item_saved');
      markStepComplete('item_saved');

      const metrics = getStoredMetrics();
      const lastMetric = metrics[metrics.length - 1];

      // Should meet target since we just started
      expect(lastMetric.metTarget).toBe(true);
    });

    it('marks metTarget false when over target', () => {
      const session = startOnboardingSession();
      // Set start time to be over target
      session.startedAt = Date.now() - ONBOARDING_TARGET_MS - 10000;

      markStepStart('item_saved');
      markStepComplete('item_saved');

      const metrics = getStoredMetrics();
      const lastMetric = metrics[metrics.length - 1];
      expect(lastMetric.metTarget).toBe(false);
    });
  });

  describe('storeMetrics and getStoredMetrics', () => {
    it('stores metrics in memory', () => {
      const metrics: OnboardingMetrics = {
        sessionId: 'test_123',
        startedAt: Date.now(),
        steps: [],
        isComplete: true,
        metTarget: true,
        stepsExceedingTarget: [],
        totalDurationMs: 60000,
      };

      storeMetrics(metrics);

      const stored = getStoredMetrics();
      expect(stored.some((m) => m.sessionId === 'test_123')).toBe(true);
    });

    it('stores metrics in localStorage', () => {
      const metrics: OnboardingMetrics = {
        sessionId: 'test_456',
        startedAt: Date.now(),
        steps: [],
        isComplete: true,
        metTarget: true,
        stepsExceedingTarget: [],
        totalDurationMs: 60000,
      };

      storeMetrics(metrics);

      const stored = localStorage.getItem('onboarding_metrics');
      expect(stored).not.toBeNull();

      const parsed = JSON.parse(stored!);
      expect(parsed.some((m: OnboardingMetrics) => m.sessionId === 'test_456')).toBe(true);
    });

    it('limits stored metrics to prevent memory issues', () => {
      // Store more than MAX_STORED_METRICS
      for (let i = 0; i < 110; i++) {
        storeMetrics({
          sessionId: `test_${i}`,
          startedAt: Date.now(),
          steps: [],
          isComplete: true,
          metTarget: true,
          stepsExceedingTarget: [],
        });
      }

      const stored = getStoredMetrics();
      // Should be limited (100 in memory + up to 50 in localStorage, deduped)
      expect(stored.length).toBeLessThanOrEqual(150);
    });
  });

  describe('getOnboardingStats', () => {
    it('returns zero stats when no metrics', () => {
      const stats = getOnboardingStats();

      expect(stats.totalSessions).toBe(0);
      expect(stats.completedSessions).toBe(0);
      expect(stats.completionRate).toBe(0);
      expect(stats.avgDurationMs).toBe(0);
    });

    it('calculates completion rate correctly', () => {
      // Store 3 sessions: 2 complete, 1 incomplete
      storeMetrics({
        sessionId: 'complete_1',
        startedAt: Date.now() - 60000,
        completedAt: Date.now(),
        steps: [],
        isComplete: true,
        metTarget: true,
        stepsExceedingTarget: [],
        totalDurationMs: 60000,
      });

      storeMetrics({
        sessionId: 'complete_2',
        startedAt: Date.now() - 120000,
        completedAt: Date.now(),
        steps: [],
        isComplete: true,
        metTarget: true,
        stepsExceedingTarget: [],
        totalDurationMs: 120000,
      });

      storeMetrics({
        sessionId: 'incomplete_1',
        startedAt: Date.now(),
        steps: [],
        isComplete: false,
        metTarget: false,
        stepsExceedingTarget: [],
        dropOff: {
          event: 'signup_abandoned',
          lastStep: 'signup_form',
          timestamp: Date.now(),
          elapsedMs: 30000,
        },
      });

      const stats = getOnboardingStats();

      expect(stats.totalSessions).toBe(3);
      expect(stats.completedSessions).toBe(2);
      expect(stats.completionRate).toBeCloseTo(66.67, 0);
    });

    it('calculates average duration correctly', () => {
      storeMetrics({
        sessionId: 'test_1',
        startedAt: Date.now() - 60000,
        completedAt: Date.now(),
        steps: [],
        isComplete: true,
        metTarget: true,
        stepsExceedingTarget: [],
        totalDurationMs: 60000,
      });

      storeMetrics({
        sessionId: 'test_2',
        startedAt: Date.now() - 120000,
        completedAt: Date.now(),
        steps: [],
        isComplete: true,
        metTarget: true,
        stepsExceedingTarget: [],
        totalDurationMs: 120000,
      });

      const stats = getOnboardingStats();
      expect(stats.avgDurationMs).toBe(90000);
    });

    it('tracks drop-offs by step', () => {
      storeMetrics({
        sessionId: 'dropout_1',
        startedAt: Date.now(),
        steps: [],
        isComplete: false,
        metTarget: false,
        stepsExceedingTarget: [],
        dropOff: {
          event: 'privacy_declined',
          lastStep: 'privacy_screen',
          timestamp: Date.now(),
          elapsedMs: 5000,
        },
      });

      storeMetrics({
        sessionId: 'dropout_2',
        startedAt: Date.now(),
        steps: [],
        isComplete: false,
        metTarget: false,
        stepsExceedingTarget: [],
        dropOff: {
          event: 'privacy_declined',
          lastStep: 'privacy_screen',
          timestamp: Date.now(),
          elapsedMs: 3000,
        },
      });

      const stats = getOnboardingStats();
      expect(stats.dropOffsByStep['privacy_screen']).toBe(2);
    });

    it('calculates under target rate', () => {
      storeMetrics({
        sessionId: 'under_target',
        startedAt: Date.now() - 60000,
        completedAt: Date.now(),
        steps: [],
        isComplete: true,
        metTarget: true,
        stepsExceedingTarget: [],
        totalDurationMs: 60000,
      });

      storeMetrics({
        sessionId: 'over_target',
        startedAt: Date.now() - 200000,
        completedAt: Date.now(),
        steps: [],
        isComplete: true,
        metTarget: false,
        stepsExceedingTarget: [],
        totalDurationMs: 200000,
      });

      const stats = getOnboardingStats();
      expect(stats.underTargetRate).toBe(50);
    });
  });

  describe('getElapsedTime', () => {
    it('returns 0 when no active session', () => {
      expect(getElapsedTime()).toBe(0);
    });

    it('returns elapsed time for active session', async () => {
      startOnboardingSession();

      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(getElapsedTime()).toBeGreaterThanOrEqual(5);
    });
  });

  describe('getCurrentStepInfo', () => {
    it('returns null when no active session', () => {
      expect(getCurrentStepInfo()).toBeNull();
    });

    it('returns current step with duration', async () => {
      startOnboardingSession();

      await new Promise((resolve) => setTimeout(resolve, 10));

      const info = getCurrentStepInfo();
      expect(info?.step).toBe('app_open');
      expect(info?.durationMs).toBeGreaterThanOrEqual(5);
    });
  });

  describe('formatDuration', () => {
    it('formats seconds only', () => {
      expect(formatDuration(5000)).toBe('5s');
      expect(formatDuration(45000)).toBe('45s');
    });

    it('formats minutes and seconds', () => {
      expect(formatDuration(60000)).toBe('1m 0s');
      expect(formatDuration(90000)).toBe('1m 30s');
      expect(formatDuration(180000)).toBe('3m 0s');
    });
  });

  describe('getStepDisplayName', () => {
    it('returns human-readable names for all steps', () => {
      expect(getStepDisplayName('app_open')).toBe('App Opened');
      expect(getStepDisplayName('privacy_screen')).toBe('Privacy Screen');
      expect(getStepDisplayName('signup_form')).toBe('Sign Up Form');
      expect(getStepDisplayName('account_created')).toBe('Account Created');
      expect(getStepDisplayName('dashboard_loaded')).toBe('Dashboard Loaded');
      expect(getStepDisplayName('location_started')).toBe('Location Setup Started');
      expect(getStepDisplayName('location_created')).toBe('Location Created');
      expect(getStepDisplayName('item_started')).toBe('Item Entry Started');
      expect(getStepDisplayName('item_saved')).toBe('First Item Saved');
    });
  });

  describe('hasCompletedOnboarding and markOnboardingCompleted', () => {
    it('returns false initially', () => {
      expect(hasCompletedOnboarding()).toBe(false);
    });

    it('returns true after marking complete', () => {
      markOnboardingCompleted();
      expect(hasCompletedOnboarding()).toBe(true);
    });

    it('persists to localStorage', () => {
      markOnboardingCompleted();
      expect(localStorage.getItem('onboarding_completed')).toBe('true');
    });
  });

  describe('clearMetrics', () => {
    it('clears all stored metrics', () => {
      startOnboardingSession();
      storeMetrics({
        sessionId: 'test',
        startedAt: Date.now(),
        steps: [],
        isComplete: true,
        metTarget: true,
        stepsExceedingTarget: [],
      });

      clearMetrics();

      expect(getActiveSession()).toBeNull();
      expect(getStoredMetrics().length).toBe(0);
      expect(localStorage.getItem('onboarding_metrics')).toBeNull();
    });
  });

  describe('ONBOARDING_TARGET_MS', () => {
    it('is set to 3 minutes (180 seconds)', () => {
      expect(ONBOARDING_TARGET_MS).toBe(180000);
    });
  });
});

/**
 * Feature Flags System
 *
 * Controls gradual rollout of new features.
 * Set environment variables in .env.local to enable/disable features.
 */

export const FEATURES = {
  /**
   * Enable ItemHistory tracking for all operations
   * Immutable event log for "Truth Over Time"
   */
  ENABLE_HISTORY_TRACKING: process.env.NEXT_PUBLIC_ENABLE_HISTORY === 'true',

  /**
   * Enable moving workflow features
   * Moving project management, packing, unpacking
   */
  ENABLE_MOVING_WORKFLOW: process.env.NEXT_PUBLIC_ENABLE_MOVES === 'true',

  /**
   * Enable video capture for batch item detection
   * Video sweep room scanning with AI
   */
  ENABLE_VIDEO_CAPTURE: process.env.NEXT_PUBLIC_ENABLE_VIDEO === 'true',

  /**
   * Enable offline mode with service worker
   * PWA offline support with background sync
   */
  OFFLINE_MODE: process.env.NEXT_PUBLIC_OFFLINE_MODE === 'true',
} as const;

/**
 * Helper to check if a feature is enabled
 */
export function isFeatureEnabled(feature: keyof typeof FEATURES): boolean {
  return FEATURES[feature];
}

/**
 * Get all enabled features
 */
export function getEnabledFeatures(): string[] {
  return Object.entries(FEATURES)
    .filter(([_, enabled]) => enabled)
    .map(([name]) => name);
}

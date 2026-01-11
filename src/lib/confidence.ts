/**
 * AI Confidence Level Utilities
 *
 * AI-001: AI confidence display - Show suggestion reliability
 *
 * Defines confidence thresholds and provides utilities for
 * displaying AI suggestion reliability to users.
 */

/**
 * Confidence level classifications
 * - HIGH: >80% confidence - solid, reliable suggestion
 * - MEDIUM: 50-80% confidence - reasonable guess
 * - LOW: <50% confidence - AI guess, needs verification
 */
export type ConfidenceLevel = 'high' | 'medium' | 'low';

/**
 * Confidence thresholds (0-1 scale internally, 0-100 for display)
 */
export const CONFIDENCE_THRESHOLDS = {
  HIGH: 0.8, // 80%
  MEDIUM: 0.5, // 50%
} as const;

/**
 * Get confidence level from numeric value (0-1)
 */
export function getConfidenceLevel(confidence: number | undefined): ConfidenceLevel {
  if (confidence === undefined || confidence === null) {
    return 'medium'; // Default to medium if not provided
  }

  if (confidence > CONFIDENCE_THRESHOLDS.HIGH) {
    return 'high';
  }

  if (confidence >= CONFIDENCE_THRESHOLDS.MEDIUM) {
    return 'medium';
  }

  return 'low';
}

/**
 * Get display label for confidence level
 */
export function getConfidenceLabel(level: ConfidenceLevel): string {
  switch (level) {
    case 'high':
      return 'High confidence';
    case 'medium':
      return 'Medium confidence';
    case 'low':
      return 'AI guess';
  }
}

/**
 * Get percentage display from confidence value (0-1 -> "85%")
 */
export function getConfidencePercentage(confidence: number | undefined): string {
  if (confidence === undefined || confidence === null) {
    return 'Unknown';
  }
  return `${Math.round(confidence * 100)}%`;
}

/**
 * Check if confidence is considered low (needs verification)
 */
export function isLowConfidence(confidence: number | undefined): boolean {
  return getConfidenceLevel(confidence) === 'low';
}

/**
 * Check if confidence is considered high (reliable)
 */
export function isHighConfidence(confidence: number | undefined): boolean {
  return getConfidenceLevel(confidence) === 'high';
}

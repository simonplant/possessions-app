'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  getConfidenceLevel,
  getConfidenceLabel,
  getConfidencePercentage,
  type ConfidenceLevel,
} from '@/lib/confidence';

/**
 * Props for ConfidenceIndicator component
 */
export interface ConfidenceIndicatorProps {
  /** Confidence value from 0-1 */
  confidence: number | undefined;
  /** Show percentage value alongside label */
  showPercentage?: boolean;
  /** Size variant */
  size?: 'sm' | 'md';
  /** Additional CSS classes */
  className?: string;
}

/**
 * Styling configuration for each confidence level
 */
const LEVEL_STYLES: Record<ConfidenceLevel, { badge: string; border: string }> = {
  high: {
    badge: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800',
    border: 'border-solid',
  },
  medium: {
    badge: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800',
    border: 'border-solid',
  },
  low: {
    badge: 'bg-yellow-100 text-yellow-800 border-yellow-300 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-700',
    border: 'border-dashed',
  },
};

/**
 * ConfidenceIndicator Component
 *
 * AI-001: AI confidence display - Show suggestion reliability
 *
 * Displays AI confidence level with distinct styling:
 * - High (>80%): Solid green styling, reliable suggestion
 * - Medium (50-80%): Solid blue styling, reasonable guess
 * - Low (<50%): Dashed yellow border with "AI guess" label
 *
 * Users can override any suggestion regardless of confidence level.
 */
export const ConfidenceIndicator = React.memo(function ConfidenceIndicator({
  confidence,
  showPercentage = false,
  size = 'sm',
  className,
}: ConfidenceIndicatorProps) {
  const level = getConfidenceLevel(confidence);
  const label = getConfidenceLabel(level);
  const percentage = getConfidencePercentage(confidence);
  const styles = LEVEL_STYLES[level];

  const displayText = showPercentage && confidence !== undefined
    ? `${label} (${percentage})`
    : label;

  return (
    <Badge
      variant="outline"
      className={cn(
        styles.badge,
        styles.border,
        size === 'sm' ? 'text-xs px-2 py-0.5' : 'text-sm px-2.5 py-1',
        className
      )}
      aria-label={`AI confidence: ${label}${showPercentage ? `, ${percentage}` : ''}`}
    >
      {displayText}
    </Badge>
  );
});

ConfidenceIndicator.displayName = 'ConfidenceIndicator';

/**
 * Compact confidence indicator for tight spaces (thumbnails, cards)
 */
export interface CompactConfidenceIndicatorProps {
  /** Confidence value from 0-1 */
  confidence: number | undefined;
  /** Additional CSS classes */
  className?: string;
}

export const CompactConfidenceIndicator = React.memo(function CompactConfidenceIndicator({
  confidence,
  className,
}: CompactConfidenceIndicatorProps) {
  const level = getConfidenceLevel(confidence);

  // Only show for low confidence items that need user attention
  if (level !== 'low') {
    return null;
  }

  const styles = LEVEL_STYLES.low;

  return (
    <Badge
      variant="outline"
      className={cn(
        styles.badge,
        styles.border,
        'text-xs px-2 py-0.5',
        className
      )}
      aria-label="Low confidence AI suggestion - please verify"
    >
      AI guess
    </Badge>
  );
});

CompactConfidenceIndicator.displayName = 'CompactConfidenceIndicator';

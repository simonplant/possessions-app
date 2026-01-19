'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/**
 * Search confidence level classifications
 * Based on match score from 0-100
 */
export type SearchConfidenceLevel = 'high' | 'medium' | 'low';

/**
 * Thresholds for search confidence levels (0-100 scale)
 */
export const SEARCH_CONFIDENCE_THRESHOLDS = {
  HIGH: 80, // >80%
  MEDIUM: 50, // 50-80%
} as const;

/**
 * Get search confidence level from match score (0-100)
 */
export function getSearchConfidenceLevel(matchScore: number | undefined): SearchConfidenceLevel {
  if (matchScore === undefined || matchScore === null) {
    return 'low';
  }

  if (matchScore > SEARCH_CONFIDENCE_THRESHOLDS.HIGH) {
    return 'high';
  }

  if (matchScore >= SEARCH_CONFIDENCE_THRESHOLDS.MEDIUM) {
    return 'medium';
  }

  return 'low';
}

/**
 * Get display label for search confidence level
 */
export function getSearchConfidenceLabel(level: SearchConfidenceLevel): string {
  switch (level) {
    case 'high':
      return 'High confidence';
    case 'medium':
      return 'Medium confidence';
    case 'low':
      return 'Best guess';
  }
}

/**
 * Check if search confidence is high (>80%)
 */
export function isHighSearchConfidence(matchScore: number | undefined): boolean {
  return getSearchConfidenceLevel(matchScore) === 'high';
}

/**
 * Props for SearchConfidenceIndicator component
 */
export interface SearchConfidenceIndicatorProps {
  /** Match score from 0-100 */
  matchScore: number | undefined;
  /** Show percentage value alongside label */
  showPercentage?: boolean;
  /** Size variant */
  size?: 'sm' | 'md';
  /** Additional CSS classes */
  className?: string;
}

/**
 * Styling configuration for each confidence level
 * SEARCH-001: High (green), Medium (yellow), Low (gray with 'Best guess')
 */
const LEVEL_STYLES: Record<SearchConfidenceLevel, { badge: string; border: string }> = {
  high: {
    badge: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800',
    border: 'border-solid',
  },
  medium: {
    badge: 'bg-yellow-100 text-yellow-800 border-yellow-300 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-700',
    border: 'border-solid',
  },
  low: {
    badge: 'bg-muted text-muted-foreground border-border dark:bg-gray-800/50 dark:text-muted-foreground dark:border-gray-600',
    border: 'border-dashed',
  },
};

/**
 * SearchConfidenceIndicator Component
 *
 * SEARCH-001: Search confidence display - Show match quality in results
 *
 * Displays search result confidence level with distinct styling:
 * - High (>80%): Solid green - exact or strong prefix match
 * - Medium (50-80%): Solid yellow - reasonable match
 * - Low (<50%): Dashed gray with "Best guess" label
 */
export const SearchConfidenceIndicator = React.memo(function SearchConfidenceIndicator({
  matchScore,
  showPercentage = true,
  size = 'sm',
  className,
}: SearchConfidenceIndicatorProps) {
  const level = getSearchConfidenceLevel(matchScore);
  const label = getSearchConfidenceLabel(level);
  const styles = LEVEL_STYLES[level];

  const percentage = matchScore !== undefined ? `${Math.round(matchScore)}%` : 'Unknown';
  const displayText = showPercentage && matchScore !== undefined
    ? `${percentage}`
    : label;

  // For low confidence with showPercentage, append "Best guess" suffix
  const showBestGuessSuffix = level === 'low' && showPercentage && matchScore !== undefined;

  return (
    <Badge
      variant="outline"
      className={cn(
        styles.badge,
        styles.border,
        size === 'sm' ? 'text-xs px-2 py-0.5' : 'text-sm px-2.5 py-1',
        className
      )}
      aria-label={`Match confidence: ${label}, ${percentage}`}
    >
      {displayText}
      {showBestGuessSuffix && (
        <span className="ml-1 opacity-75">· Best guess</span>
      )}
    </Badge>
  );
});

SearchConfidenceIndicator.displayName = 'SearchConfidenceIndicator';

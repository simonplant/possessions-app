'use client';

import * as React from 'react';
import { SubscriptionTier } from '@/services/stripe';

export interface TierLimitInfo {
  current: number;
  limit: number;
  unlimited: boolean;
  remaining: number | null;
  percentage: number;
  canCreate: boolean;
}

export interface TierLimitsResponse {
  tier: SubscriptionTier;
  status: string | null;
  currentPeriodEnd: string | null;
  limits: {
    items: TierLimitInfo;
    properties: TierLimitInfo;
  };
  features: string[];
  upgradeAvailable: boolean;
}

export interface UseTierLimitsResult {
  /** Current tier limits data */
  data: TierLimitsResponse | null;
  /** Loading state */
  isLoading: boolean;
  /** Error state */
  error: Error | null;
  /** Refetch the limits */
  refetch: () => Promise<void>;
  /** Check if user can create an item */
  canCreateItem: boolean;
  /** Check if user can create a property */
  canCreateProperty: boolean;
  /** Check if user is near item limit (>80%) */
  isNearItemLimit: boolean;
  /** Check if user is near property limit (>80%) */
  isNearPropertyLimit: boolean;
}

/**
 * useTierLimits Hook
 * PAY-003: Client-side hook for checking tier limits and displaying upgrade prompts
 *
 * @example
 * ```tsx
 * const { canCreateItem, isNearItemLimit, data } = useTierLimits();
 *
 * if (!canCreateItem) {
 *   return <UpgradePrompt context="items" limit={data?.limits.items.limit} />;
 * }
 * ```
 */
export function useTierLimits(): UseTierLimitsResult {
  const [data, setData] = React.useState<TierLimitsResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<Error | null>(null);

  const fetchLimits = React.useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await fetch('/api/tier/limits');

      if (!response.ok) {
        throw new Error(`Failed to fetch tier limits: ${response.status}`);
      }

      const limitsData = await response.json();
      setData(limitsData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch tier limits'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchLimits();
  }, [fetchLimits]);

  const canCreateItem = data?.limits.items.canCreate ?? true;
  const canCreateProperty = data?.limits.properties.canCreate ?? true;
  const isNearItemLimit = (data?.limits.items.percentage ?? 0) >= 80;
  const isNearPropertyLimit = (data?.limits.properties.percentage ?? 0) >= 80;

  return {
    data,
    isLoading,
    error,
    refetch: fetchLimits,
    canCreateItem,
    canCreateProperty,
    isNearItemLimit,
    isNearPropertyLimit,
  };
}

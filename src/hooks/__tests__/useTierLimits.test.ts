/**
 * @jest-environment jsdom
 */

/**
 * useTierLimits Hook Tests
 * PAY-003: Tier enforcement - Apply limits based on subscription
 *
 * Tests cover:
 * - Fetching tier limits from API
 * - Loading and error states
 * - Helper functions (canCreateItem, canCreateProperty)
 * - Near limit warnings
 * - Refetch functionality
 */

import { renderHook, waitFor, act } from '@testing-library/react';
import { useTierLimits, TierLimitsResponse } from '../useTierLimits';

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe('useTierLimits', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  const mockFreeTierResponse: TierLimitsResponse = {
    tier: 'free',
    status: null,
    currentPeriodEnd: null,
    limits: {
      items: {
        current: 25,
        limit: 50,
        unlimited: false,
        remaining: 25,
        percentage: 50,
        canCreate: true,
      },
      properties: {
        current: 0,
        limit: 1,
        unlimited: false,
        remaining: 1,
        percentage: 0,
        canCreate: true,
      },
    },
    features: ['Up to 50 items', '1 property'],
    upgradeAvailable: true,
  };

  const mockPremiumTierResponse: TierLimitsResponse = {
    tier: 'premium',
    status: 'active',
    currentPeriodEnd: '2026-02-10T00:00:00Z',
    limits: {
      items: {
        current: 1000,
        limit: -1,
        unlimited: true,
        remaining: null,
        percentage: 0,
        canCreate: true,
      },
      properties: {
        current: 5,
        limit: -1,
        unlimited: true,
        remaining: null,
        percentage: 0,
        canCreate: true,
      },
    },
    features: ['Unlimited items', 'Unlimited properties'],
    upgradeAvailable: false,
  };

  describe('Initial Fetch', () => {
    it('fetches tier limits on mount', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse),
      });

      renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/tier/limits');
      });
    });

    it('sets loading state while fetching', () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse),
      });

      const { result } = renderHook(() => useTierLimits());
      expect(result.current.isLoading).toBe(true);
    });

    it('sets data after successful fetch', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.data).toEqual(mockFreeTierResponse);
      expect(result.current.error).toBeNull();
    });
  });

  describe('Error Handling', () => {
    it('sets error on fetch failure', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.error).toBeInstanceOf(Error);
      expect(result.current.error?.message).toContain('Failed to fetch tier limits');
    });

    it('sets error on network failure', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.error).toBeInstanceOf(Error);
    });
  });

  describe('canCreateItem', () => {
    it('returns true when under item limit', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.canCreateItem).toBe(true);
    });

    it('returns false when at item limit', async () => {
      const atLimitResponse = {
        ...mockFreeTierResponse,
        limits: {
          ...mockFreeTierResponse.limits,
          items: {
            ...mockFreeTierResponse.limits.items,
            current: 50,
            remaining: 0,
            percentage: 100,
            canCreate: false,
          },
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(atLimitResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.canCreateItem).toBe(false);
    });

    it('returns true when unlimited (premium tier)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockPremiumTierResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.canCreateItem).toBe(true);
    });

    it('defaults to true while loading', () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => new Promise(() => {}), // Never resolves
      });

      const { result } = renderHook(() => useTierLimits());

      expect(result.current.canCreateItem).toBe(true);
    });
  });

  describe('canCreateProperty', () => {
    it('returns true when under property limit', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.canCreateProperty).toBe(true);
    });

    it('returns false when at property limit', async () => {
      const atLimitResponse = {
        ...mockFreeTierResponse,
        limits: {
          ...mockFreeTierResponse.limits,
          properties: {
            ...mockFreeTierResponse.limits.properties,
            current: 1,
            remaining: 0,
            percentage: 100,
            canCreate: false,
          },
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(atLimitResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.canCreateProperty).toBe(false);
    });
  });

  describe('isNearItemLimit', () => {
    it('returns false when under 80% of limit', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse), // 50% usage
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.isNearItemLimit).toBe(false);
    });

    it('returns true when at or over 80% of limit', async () => {
      const nearLimitResponse = {
        ...mockFreeTierResponse,
        limits: {
          ...mockFreeTierResponse.limits,
          items: {
            ...mockFreeTierResponse.limits.items,
            current: 45,
            remaining: 5,
            percentage: 90,
          },
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(nearLimitResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.isNearItemLimit).toBe(true);
    });

    it('returns false for unlimited tier', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockPremiumTierResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.isNearItemLimit).toBe(false);
    });
  });

  describe('isNearPropertyLimit', () => {
    it('returns false when under 80% of limit', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse), // 0% usage
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.isNearPropertyLimit).toBe(false);
    });

    it('returns true when at or over 80% of limit', async () => {
      const nearLimitResponse = {
        ...mockFreeTierResponse,
        limits: {
          ...mockFreeTierResponse.limits,
          properties: {
            ...mockFreeTierResponse.limits.properties,
            current: 1,
            percentage: 100,
          },
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(nearLimitResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.isNearPropertyLimit).toBe(true);
    });
  });

  describe('refetch', () => {
    it('refetches tier limits when called', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Setup for refetch
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockPremiumTierResponse),
      });

      await act(async () => {
        await result.current.refetch();
      });

      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(result.current.data?.tier).toBe('premium');
    });

    it('clears error on successful refetch', async () => {
      // First fetch fails
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.error).not.toBeNull();
      });

      // Refetch succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse),
      });

      await act(async () => {
        await result.current.refetch();
      });

      expect(result.current.error).toBeNull();
      expect(result.current.data).not.toBeNull();
    });
  });

  describe('Data Structure', () => {
    it('returns tier information', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.data).not.toBeNull();
      });

      expect(result.current.data?.tier).toBe('free');
      expect(result.current.data?.upgradeAvailable).toBe(true);
    });

    it('returns limit details', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.data).not.toBeNull();
      });

      expect(result.current.data?.limits.items.current).toBe(25);
      expect(result.current.data?.limits.items.limit).toBe(50);
      expect(result.current.data?.limits.items.remaining).toBe(25);
    });

    it('returns features list', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockFreeTierResponse),
      });

      const { result } = renderHook(() => useTierLimits());

      await waitFor(() => {
        expect(result.current.data).not.toBeNull();
      });

      expect(result.current.data?.features).toContain('Up to 50 items');
    });
  });
});

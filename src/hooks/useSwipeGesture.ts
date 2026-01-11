'use client';

import { useRef, useCallback, RefObject } from 'react';

export interface SwipeHandlers {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onSwipeUp?: () => void;
  onSwipeDown?: () => void;
  onSwiping?: (deltaX: number, deltaY: number) => void;
  onSwipeEnd?: () => void;
}

export interface SwipeConfig {
  /** Minimum distance in pixels to trigger a swipe (default: 50) */
  threshold?: number;
  /** Whether to prevent default touch behavior (default: false) */
  preventDefault?: boolean;
  /** Minimum velocity to trigger a swipe even if threshold not met (default: 0.3 px/ms) */
  velocityThreshold?: number;
}

interface SwipeState {
  startX: number;
  startY: number;
  startTime: number;
  currentX: number;
  currentY: number;
}

/**
 * Hook to detect swipe gestures on touch devices.
 * Returns touch event handlers to attach to the target element.
 */
export function useSwipeGesture(
  handlers: SwipeHandlers,
  config: SwipeConfig = {}
): {
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onTouchEnd: (e: React.TouchEvent) => void;
} {
  const { threshold = 50, preventDefault = false, velocityThreshold = 0.3 } = config;

  const swipeState = useRef<SwipeState | null>(null);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;

    const touch = e.touches[0];
    swipeState.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      currentX: touch.clientX,
      currentY: touch.clientY,
    };
  }, []);

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!swipeState.current || e.touches.length !== 1) return;

      const touch = e.touches[0];
      swipeState.current.currentX = touch.clientX;
      swipeState.current.currentY = touch.clientY;

      const deltaX = touch.clientX - swipeState.current.startX;
      const deltaY = touch.clientY - swipeState.current.startY;

      if (preventDefault) {
        e.preventDefault();
      }

      handlers.onSwiping?.(deltaX, deltaY);
    },
    [handlers, preventDefault]
  );

  const onTouchEnd = useCallback(
    (_e: React.TouchEvent) => {
      if (!swipeState.current) return;

      const { startX, startY, startTime, currentX, currentY } = swipeState.current;
      const deltaX = currentX - startX;
      const deltaY = currentY - startY;
      const deltaTime = Date.now() - startTime;
      const velocity = Math.sqrt(deltaX * deltaX + deltaY * deltaY) / deltaTime;

      // Determine if this is a valid swipe
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);

      // Only trigger if the swipe is more horizontal than vertical (or vice versa)
      const isHorizontal = absX > absY;
      const meetsThreshold = isHorizontal ? absX >= threshold : absY >= threshold;
      const meetsVelocity = velocity >= velocityThreshold;

      if (meetsThreshold || meetsVelocity) {
        if (isHorizontal) {
          if (deltaX > 0) {
            handlers.onSwipeRight?.();
          } else {
            handlers.onSwipeLeft?.();
          }
        } else {
          if (deltaY > 0) {
            handlers.onSwipeDown?.();
          } else {
            handlers.onSwipeUp?.();
          }
        }
      }

      handlers.onSwipeEnd?.();
      swipeState.current = null;
    },
    [handlers, threshold, velocityThreshold]
  );

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
  };
}

/**
 * Hook to attach swipe gesture detection to a ref.
 * Useful when you need to attach to an existing element ref.
 */
export function useSwipeGestureRef<T extends HTMLElement>(
  ref: RefObject<T | null>,
  handlers: SwipeHandlers,
  config: SwipeConfig = {}
): void {
  const { threshold = 50, velocityThreshold = 0.3 } = config;

  const swipeState = useRef<SwipeState | null>(null);

  const handleTouchStart = useCallback((e: TouchEvent) => {
    if (e.touches.length !== 1) return;

    const touch = e.touches[0];
    swipeState.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      currentX: touch.clientX,
      currentY: touch.clientY,
    };
  }, []);

  const handleTouchMove = useCallback(
    (e: TouchEvent) => {
      if (!swipeState.current || e.touches.length !== 1) return;

      const touch = e.touches[0];
      swipeState.current.currentX = touch.clientX;
      swipeState.current.currentY = touch.clientY;

      const deltaX = touch.clientX - swipeState.current.startX;
      const deltaY = touch.clientY - swipeState.current.startY;

      handlers.onSwiping?.(deltaX, deltaY);
    },
    [handlers]
  );

  const handleTouchEnd = useCallback(() => {
    if (!swipeState.current) return;

    const { startX, startY, startTime, currentX, currentY } = swipeState.current;
    const deltaX = currentX - startX;
    const deltaY = currentY - startY;
    const deltaTime = Date.now() - startTime;
    const velocity = Math.sqrt(deltaX * deltaX + deltaY * deltaY) / deltaTime;

    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);
    const isHorizontal = absX > absY;
    const meetsThreshold = isHorizontal ? absX >= threshold : absY >= threshold;
    const meetsVelocity = velocity >= velocityThreshold;

    if (meetsThreshold || meetsVelocity) {
      if (isHorizontal) {
        if (deltaX > 0) {
          handlers.onSwipeRight?.();
        } else {
          handlers.onSwipeLeft?.();
        }
      } else {
        if (deltaY > 0) {
          handlers.onSwipeDown?.();
        } else {
          handlers.onSwipeUp?.();
        }
      }
    }

    handlers.onSwipeEnd?.();
    swipeState.current = null;
  }, [handlers, threshold, velocityThreshold]);

  // Note: This hook only sets up handlers, actual attachment should be done via useEffect
  // in the consuming component to avoid memory leaks
  useCallback(() => {
    const element = ref.current;
    if (!element) return;

    element.addEventListener('touchstart', handleTouchStart);
    element.addEventListener('touchmove', handleTouchMove);
    element.addEventListener('touchend', handleTouchEnd);

    return () => {
      element.removeEventListener('touchstart', handleTouchStart);
      element.removeEventListener('touchmove', handleTouchMove);
      element.removeEventListener('touchend', handleTouchEnd);
    };
  }, [ref, handleTouchStart, handleTouchMove, handleTouchEnd]);
}

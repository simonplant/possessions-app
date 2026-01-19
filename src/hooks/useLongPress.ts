'use client';

import { useRef, useCallback, useEffect } from 'react';

export interface UseLongPressOptions {
  /** Time in ms before long press triggers (default: 500ms) */
  threshold?: number;
  /** Called when long press is triggered */
  onLongPress: () => void;
  /** Called on regular click (not long press) */
  onClick?: () => void;
  /** Whether long press is enabled */
  enabled?: boolean;
}

export interface UseLongPressHandlers {
  onMouseDown: (e: React.MouseEvent) => void;
  onMouseUp: (e: React.MouseEvent) => void;
  onMouseLeave: (e: React.MouseEvent) => void;
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchEnd: (e: React.TouchEvent) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

/**
 * Hook for detecting long-press gestures on touch and mouse devices.
 * Returns event handlers to attach to the target element.
 *
 * @example
 * ```tsx
 * const longPressHandlers = useLongPress({
 *   onLongPress: () => enterSelectionMode(),
 *   onClick: () => navigateToItem(),
 *   threshold: 500,
 * });
 *
 * return <div {...longPressHandlers}>Press me</div>;
 * ```
 */
export function useLongPress({
  threshold = 500,
  onLongPress,
  onClick,
  enabled = true,
}: UseLongPressOptions): UseLongPressHandlers {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPressRef = useRef(false);
  const startPositionRef = useRef<{ x: number; y: number } | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startPress = useCallback(
    (x: number, y: number) => {
      if (!enabled) return;

      isLongPressRef.current = false;
      startPositionRef.current = { x, y };

      clearTimer();
      timerRef.current = setTimeout(() => {
        isLongPressRef.current = true;
        onLongPress();
      }, threshold);
    },
    [enabled, threshold, onLongPress, clearTimer]
  );

  const endPress = useCallback(() => {
    clearTimer();

    if (!isLongPressRef.current && onClick) {
      onClick();
    }

    isLongPressRef.current = false;
    startPositionRef.current = null;
  }, [clearTimer, onClick]);

  const cancelPress = useCallback(() => {
    clearTimer();
    isLongPressRef.current = false;
    startPositionRef.current = null;
  }, [clearTimer]);

  // Clean up timer on unmount to prevent memory leaks and state updates on unmounted components
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  // Check if finger moved too far (cancels long press)
  const checkMovement = useCallback(
    (x: number, y: number) => {
      if (!startPositionRef.current) return;

      const moveThreshold = 10; // pixels
      const deltaX = Math.abs(x - startPositionRef.current.x);
      const deltaY = Math.abs(y - startPositionRef.current.y);

      if (deltaX > moveThreshold || deltaY > moveThreshold) {
        cancelPress();
      }
    },
    [cancelPress]
  );

  // Mouse handlers
  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      startPress(e.clientX, e.clientY);
    },
    [startPress]
  );

  const onMouseUp = useCallback(
    (e: React.MouseEvent) => {
      // Prevent click if it was a long press
      if (isLongPressRef.current) {
        e.preventDefault();
        e.stopPropagation();
      }
      endPress();
    },
    [endPress]
  );

  const onMouseLeave = useCallback(() => {
    cancelPress();
  }, [cancelPress]);

  // Touch handlers
  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      const touch = e.touches[0];
      if (touch) {
        startPress(touch.clientX, touch.clientY);
      }
    },
    [startPress]
  );

  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      // Prevent click if it was a long press
      if (isLongPressRef.current) {
        e.preventDefault();
      }
      endPress();
    },
    [endPress]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      const touch = e.touches[0];
      if (touch) {
        checkMovement(touch.clientX, touch.clientY);
      }
    },
    [checkMovement]
  );

  // Prevent context menu on long press (especially on touch devices)
  const onContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (isLongPressRef.current || timerRef.current) {
        e.preventDefault();
      }
    },
    []
  );

  return {
    onMouseDown,
    onMouseUp,
    onMouseLeave,
    onTouchStart,
    onTouchEnd,
    onTouchMove,
    onContextMenu,
  };
}

/**
 * @jest-environment jsdom
 */

import { renderHook, act } from '@testing-library/react';
import React from 'react';
import { useSwipeGesture, SwipeHandlers } from '../useSwipeGesture';

// Helper to create touch events
function createTouchEvent(type: 'touchstart' | 'touchmove' | 'touchend', clientX: number, clientY: number) {
  return {
    touches: type !== 'touchend' ? [{ clientX, clientY }] : [],
    changedTouches: [{ clientX, clientY }],
    preventDefault: jest.fn(),
  } as unknown as React.TouchEvent;
}

describe('useSwipeGesture', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns touch event handlers', () => {
    const handlers: SwipeHandlers = {};
    const { result } = renderHook(() => useSwipeGesture(handlers));

    expect(typeof result.current.onTouchStart).toBe('function');
    expect(typeof result.current.onTouchMove).toBe('function');
    expect(typeof result.current.onTouchEnd).toBe('function');
  });

  describe('swipe right detection', () => {
    it('triggers onSwipeRight when swiped right past threshold', () => {
      const onSwipeRight = jest.fn();
      const onSwipeEnd = jest.fn();
      const { result } = renderHook(() =>
        useSwipeGesture({ onSwipeRight, onSwipeEnd }, { threshold: 50 })
      );

      // Simulate swipe right
      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 100, 100));
      });

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 200, 100));
      });

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 200, 100));
      });

      expect(onSwipeRight).toHaveBeenCalledTimes(1);
      expect(onSwipeEnd).toHaveBeenCalledTimes(1);
    });

    it('does not trigger onSwipeRight if swipe is below threshold and velocity', () => {
      const onSwipeRight = jest.fn();
      const { result } = renderHook(() =>
        useSwipeGesture({ onSwipeRight }, { threshold: 100, velocityThreshold: 10 })
      );

      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 100, 100));
      });

      // Advance time to make velocity low
      jest.advanceTimersByTime(500);

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 130, 100));
      });

      jest.advanceTimersByTime(500);

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 130, 100));
      });

      expect(onSwipeRight).not.toHaveBeenCalled();
    });
  });

  describe('swipe left detection', () => {
    it('triggers onSwipeLeft when swiped left past threshold', () => {
      const onSwipeLeft = jest.fn();
      const onSwipeEnd = jest.fn();
      const { result } = renderHook(() =>
        useSwipeGesture({ onSwipeLeft, onSwipeEnd }, { threshold: 50 })
      );

      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 200, 100));
      });

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 100, 100));
      });

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 100, 100));
      });

      expect(onSwipeLeft).toHaveBeenCalledTimes(1);
      expect(onSwipeEnd).toHaveBeenCalledTimes(1);
    });

    it('does not trigger onSwipeLeft if swipe is below threshold and velocity', () => {
      const onSwipeLeft = jest.fn();
      const { result } = renderHook(() =>
        useSwipeGesture({ onSwipeLeft }, { threshold: 100, velocityThreshold: 10 })
      );

      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 200, 100));
      });

      // Advance time to make velocity low
      jest.advanceTimersByTime(500);

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 170, 100));
      });

      jest.advanceTimersByTime(500);

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 170, 100));
      });

      expect(onSwipeLeft).not.toHaveBeenCalled();
    });
  });

  describe('swipe direction priority', () => {
    it('triggers horizontal swipe when horizontal distance exceeds vertical', () => {
      const onSwipeRight = jest.fn();
      const onSwipeDown = jest.fn();
      const { result } = renderHook(() =>
        useSwipeGesture({ onSwipeRight, onSwipeDown }, { threshold: 50 })
      );

      // Swipe diagonally but more horizontal
      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 100, 100));
      });

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 200, 130));
      });

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 200, 130));
      });

      expect(onSwipeRight).toHaveBeenCalledTimes(1);
      expect(onSwipeDown).not.toHaveBeenCalled();
    });

    it('triggers vertical swipe when vertical distance exceeds horizontal', () => {
      const onSwipeRight = jest.fn();
      const onSwipeDown = jest.fn();
      const { result } = renderHook(() =>
        useSwipeGesture({ onSwipeRight, onSwipeDown }, { threshold: 50 })
      );

      // Swipe diagonally but more vertical
      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 100, 100));
      });

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 130, 200));
      });

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 130, 200));
      });

      expect(onSwipeDown).toHaveBeenCalledTimes(1);
      expect(onSwipeRight).not.toHaveBeenCalled();
    });
  });

  describe('onSwiping callback', () => {
    it('calls onSwiping with delta values during swipe', () => {
      const onSwiping = jest.fn();
      const { result } = renderHook(() => useSwipeGesture({ onSwiping }));

      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 100, 100));
      });

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 150, 120));
      });

      expect(onSwiping).toHaveBeenCalledWith(50, 20);

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 200, 110));
      });

      expect(onSwiping).toHaveBeenCalledWith(100, 10);
    });
  });

  describe('multi-touch handling', () => {
    it('ignores multi-touch events', () => {
      const onSwipeRight = jest.fn();
      const { result } = renderHook(() => useSwipeGesture({ onSwipeRight }));

      // Multi-touch start event
      const multiTouchEvent = {
        touches: [
          { clientX: 100, clientY: 100 },
          { clientX: 150, clientY: 150 },
        ],
        preventDefault: jest.fn(),
      } as unknown as React.TouchEvent;

      act(() => {
        result.current.onTouchStart(multiTouchEvent);
      });

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 200, 100));
      });

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 200, 100));
      });

      expect(onSwipeRight).not.toHaveBeenCalled();
    });
  });

  describe('velocity-based detection', () => {
    it('triggers swipe on fast movement even if below threshold distance', () => {
      const onSwipeRight = jest.fn();
      const { result } = renderHook(() =>
        useSwipeGesture({ onSwipeRight }, { threshold: 100, velocityThreshold: 0.3 })
      );

      // Fast swipe with small distance
      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 100, 100));
      });

      // Move quickly (this is simulated - actual velocity depends on time)
      // The hook calculates velocity = distance / time
      // Since we use fake timers but don't advance them, time delta is small
      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 140, 100));
      });

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 140, 100));
      });

      // With very small time delta, velocity should be high enough
      expect(onSwipeRight).toHaveBeenCalled();
    });
  });

  describe('swipe up and down', () => {
    it('triggers onSwipeUp when swiped up', () => {
      const onSwipeUp = jest.fn();
      const { result } = renderHook(() =>
        useSwipeGesture({ onSwipeUp }, { threshold: 50 })
      );

      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 100, 200));
      });

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 100, 100));
      });

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 100, 100));
      });

      expect(onSwipeUp).toHaveBeenCalledTimes(1);
    });

    it('triggers onSwipeDown when swiped down', () => {
      const onSwipeDown = jest.fn();
      const { result } = renderHook(() =>
        useSwipeGesture({ onSwipeDown }, { threshold: 50 })
      );

      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 100, 100));
      });

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 100, 200));
      });

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 100, 200));
      });

      expect(onSwipeDown).toHaveBeenCalledTimes(1);
    });
  });

  describe('default configuration', () => {
    it('uses default threshold of 50 when not specified', () => {
      const onSwipeRight = jest.fn();
      const { result } = renderHook(() => useSwipeGesture({ onSwipeRight }));

      // Swipe exactly 50px (should trigger with default threshold)
      act(() => {
        result.current.onTouchStart(createTouchEvent('touchstart', 100, 100));
      });

      act(() => {
        result.current.onTouchMove(createTouchEvent('touchmove', 150, 100));
      });

      act(() => {
        result.current.onTouchEnd(createTouchEvent('touchend', 150, 100));
      });

      expect(onSwipeRight).toHaveBeenCalled();
    });
  });
});

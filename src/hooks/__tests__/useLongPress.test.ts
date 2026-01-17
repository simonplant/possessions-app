/**
 * @jest-environment jsdom
 */
import { renderHook, act } from '@testing-library/react';
import { useLongPress } from '../useLongPress';

describe('useLongPress', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('long press detection', () => {
    it('should trigger onLongPress after threshold', () => {
      const onLongPress = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, threshold: 500 })
      );

      // Simulate mouse down
      act(() => {
        result.current.onMouseDown({ clientX: 100, clientY: 100 } as React.MouseEvent);
      });

      expect(onLongPress).not.toHaveBeenCalled();

      // Advance timer past threshold
      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(onLongPress).toHaveBeenCalledTimes(1);
    });

    it('should not trigger onLongPress before threshold', () => {
      const onLongPress = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, threshold: 500 })
      );

      act(() => {
        result.current.onMouseDown({ clientX: 100, clientY: 100 } as React.MouseEvent);
      });

      act(() => {
        jest.advanceTimersByTime(400);
      });

      act(() => {
        result.current.onMouseUp({ preventDefault: jest.fn(), stopPropagation: jest.fn() } as unknown as React.MouseEvent);
      });

      expect(onLongPress).not.toHaveBeenCalled();
    });

    it('should use default threshold of 500ms', () => {
      const onLongPress = jest.fn();
      const { result } = renderHook(() => useLongPress({ onLongPress }));

      act(() => {
        result.current.onMouseDown({ clientX: 100, clientY: 100 } as React.MouseEvent);
      });

      act(() => {
        jest.advanceTimersByTime(499);
      });

      expect(onLongPress).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(1);
      });

      expect(onLongPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('click handling', () => {
    it('should trigger onClick on short press', () => {
      const onLongPress = jest.fn();
      const onClick = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, onClick, threshold: 500 })
      );

      act(() => {
        result.current.onMouseDown({ clientX: 100, clientY: 100 } as React.MouseEvent);
      });

      act(() => {
        jest.advanceTimersByTime(200);
      });

      act(() => {
        result.current.onMouseUp({ preventDefault: jest.fn(), stopPropagation: jest.fn() } as unknown as React.MouseEvent);
      });

      expect(onLongPress).not.toHaveBeenCalled();
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('should not trigger onClick after long press', () => {
      const onLongPress = jest.fn();
      const onClick = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, onClick, threshold: 500 })
      );

      act(() => {
        result.current.onMouseDown({ clientX: 100, clientY: 100 } as React.MouseEvent);
      });

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(onLongPress).toHaveBeenCalledTimes(1);

      act(() => {
        result.current.onMouseUp({ preventDefault: jest.fn(), stopPropagation: jest.fn() } as unknown as React.MouseEvent);
      });

      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe('mouse leave cancellation', () => {
    it('should cancel long press on mouse leave', () => {
      const onLongPress = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, threshold: 500 })
      );

      act(() => {
        result.current.onMouseDown({ clientX: 100, clientY: 100 } as React.MouseEvent);
      });

      act(() => {
        jest.advanceTimersByTime(200);
      });

      act(() => {
        result.current.onMouseLeave({} as React.MouseEvent);
      });

      act(() => {
        jest.advanceTimersByTime(400);
      });

      expect(onLongPress).not.toHaveBeenCalled();
    });
  });

  describe('touch handling', () => {
    it('should trigger onLongPress on touch hold', () => {
      const onLongPress = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, threshold: 500 })
      );

      act(() => {
        result.current.onTouchStart({
          touches: [{ clientX: 100, clientY: 100 }],
        } as unknown as React.TouchEvent);
      });

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(onLongPress).toHaveBeenCalledTimes(1);
    });

    it('should trigger onClick on short touch', () => {
      const onLongPress = jest.fn();
      const onClick = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, onClick, threshold: 500 })
      );

      act(() => {
        result.current.onTouchStart({
          touches: [{ clientX: 100, clientY: 100 }],
        } as unknown as React.TouchEvent);
      });

      act(() => {
        jest.advanceTimersByTime(200);
      });

      act(() => {
        result.current.onTouchEnd({ preventDefault: jest.fn() } as unknown as React.TouchEvent);
      });

      expect(onLongPress).not.toHaveBeenCalled();
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('should cancel on touch move beyond threshold', () => {
      const onLongPress = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, threshold: 500 })
      );

      act(() => {
        result.current.onTouchStart({
          touches: [{ clientX: 100, clientY: 100 }],
        } as unknown as React.TouchEvent);
      });

      act(() => {
        jest.advanceTimersByTime(200);
      });

      // Move finger beyond the 10px threshold
      act(() => {
        result.current.onTouchMove({
          touches: [{ clientX: 115, clientY: 100 }],
        } as unknown as React.TouchEvent);
      });

      act(() => {
        jest.advanceTimersByTime(400);
      });

      expect(onLongPress).not.toHaveBeenCalled();
    });

    it('should not cancel on small touch movements', () => {
      const onLongPress = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, threshold: 500 })
      );

      act(() => {
        result.current.onTouchStart({
          touches: [{ clientX: 100, clientY: 100 }],
        } as unknown as React.TouchEvent);
      });

      act(() => {
        jest.advanceTimersByTime(200);
      });

      // Move finger slightly (within 10px threshold)
      act(() => {
        result.current.onTouchMove({
          touches: [{ clientX: 105, clientY: 103 }],
        } as unknown as React.TouchEvent);
      });

      act(() => {
        jest.advanceTimersByTime(300);
      });

      expect(onLongPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('enabled state', () => {
    it('should not trigger when disabled', () => {
      const onLongPress = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, enabled: false })
      );

      act(() => {
        result.current.onMouseDown({ clientX: 100, clientY: 100 } as React.MouseEvent);
      });

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(onLongPress).not.toHaveBeenCalled();
    });

    it('should trigger when enabled is true', () => {
      const onLongPress = jest.fn();
      const { result } = renderHook(() =>
        useLongPress({ onLongPress, enabled: true })
      );

      act(() => {
        result.current.onMouseDown({ clientX: 100, clientY: 100 } as React.MouseEvent);
      });

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(onLongPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('handler return types', () => {
    it('should return all required event handlers', () => {
      const { result } = renderHook(() =>
        useLongPress({ onLongPress: jest.fn() })
      );

      expect(typeof result.current.onMouseDown).toBe('function');
      expect(typeof result.current.onMouseUp).toBe('function');
      expect(typeof result.current.onMouseLeave).toBe('function');
      expect(typeof result.current.onTouchStart).toBe('function');
      expect(typeof result.current.onTouchEnd).toBe('function');
      expect(typeof result.current.onTouchMove).toBe('function');
    });
  });
});

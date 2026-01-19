/**
 * @jest-environment jsdom
 */
import { renderHook, act } from '@testing-library/react';
import { useRouter } from 'next/navigation';
import { useKeyboardShortcuts } from '../useKeyboardShortcuts';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
}));

const mockPush = jest.fn();
(useRouter as jest.Mock).mockReturnValue({
  push: mockPush,
});

describe('useKeyboardShortcuts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset document.activeElement for each test
    document.body.focus();
  });

  afterEach(() => {
    // Clean up any remaining event listeners
    jest.clearAllTimers();
  });

  describe('initialization', () => {
    it('should initialize with help dialog closed', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      expect(result.current.isHelpOpen).toBe(false);
    });

    it('should provide setIsHelpOpen function', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      expect(typeof result.current.setIsHelpOpen).toBe('function');
    });

    it('should provide shortcuts array', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      expect(Array.isArray(result.current.shortcuts)).toBe(true);
      expect(result.current.shortcuts.length).toBeGreaterThan(0);
    });

    it('should provide navigation shortcuts', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      expect(Array.isArray(result.current.navigationShortcuts)).toBe(true);
      expect(result.current.navigationShortcuts.length).toBe(5);
    });

    it('should start with pendingKey as null', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      expect(result.current.pendingKey).toBeNull();
    });
  });

  describe('Ctrl+K shortcut', () => {
    it('should navigate to search when Ctrl+K is pressed', () => {
      renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'k',
            ctrlKey: true,
            bubbles: true,
          })
        );
      });

      expect(mockPush).toHaveBeenCalledWith('/search');
    });

    it('should focus search input if on search page', () => {
      const mockInput = document.createElement('input');
      mockInput.type = 'search';
      mockInput.setAttribute('aria-label', 'Search inventory');
      document.body.appendChild(mockInput);
      const focusSpy = jest.spyOn(mockInput, 'focus');

      renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'k',
            ctrlKey: true,
            bubbles: true,
          })
        );
      });

      expect(focusSpy).toHaveBeenCalled();
      document.body.removeChild(mockInput);
    });
  });

  describe('help dialog shortcut', () => {
    it('should open help dialog with Ctrl+/', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: '/',
            ctrlKey: true,
            bubbles: true,
          })
        );
      });

      expect(result.current.isHelpOpen).toBe(true);
    });

    it('should open help dialog with Shift+?', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: '?',
            shiftKey: true,
            bubbles: true,
          })
        );
      });

      expect(result.current.isHelpOpen).toBe(true);
    });
  });

  describe('navigation shortcuts (g prefix)', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should navigate to home with g then h', () => {
      renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'h', bubbles: true })
        );
      });

      expect(mockPush).toHaveBeenCalledWith('/');
    });

    it('should navigate to items with g then i', () => {
      renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'i', bubbles: true })
        );
      });

      expect(mockPush).toHaveBeenCalledWith('/items');
    });

    it('should navigate to properties with g then p', () => {
      renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'p', bubbles: true })
        );
      });

      expect(mockPush).toHaveBeenCalledWith('/buildings');
    });

    it('should navigate to containers with g then c', () => {
      renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'c', bubbles: true })
        );
      });

      expect(mockPush).toHaveBeenCalledWith('/containers');
    });

    it('should navigate to settings with g then s', () => {
      renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 's', bubbles: true })
        );
      });

      expect(mockPush).toHaveBeenCalledWith('/settings');
    });

    it('should clear pending key after 1 second timeout', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      expect(result.current.pendingKey).toBe('g');

      act(() => {
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.pendingKey).toBeNull();
    });

    it('should clear previous timeout when pressing g again', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      // Press g first time
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      expect(result.current.pendingKey).toBe('g');

      // Advance time partially
      act(() => {
        jest.advanceTimersByTime(500);
      });

      // Press g again - should reset the timer
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      expect(result.current.pendingKey).toBe('g');

      // After another 500ms, pendingKey should still be 'g' (timer was reset)
      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(result.current.pendingKey).toBe('g');

      // After full 1000ms from second press, should be null
      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(result.current.pendingKey).toBeNull();
    });

    it('should clean up timeout on unmount to prevent state updates', () => {
      const clearTimeoutSpy = jest.spyOn(global, 'clearTimeout');

      const { result, unmount } = renderHook(() => useKeyboardShortcuts());

      // Press g to start a timeout
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      expect(result.current.pendingKey).toBe('g');

      // Clear the spy calls from pressing 'g' (which may clear previous timeouts)
      clearTimeoutSpy.mockClear();

      // Unmount before timeout completes
      unmount();

      // Verify clearTimeout was called during cleanup
      expect(clearTimeoutSpy).toHaveBeenCalled();

      // Advance time past when timeout would have fired - should not cause errors
      act(() => {
        jest.advanceTimersByTime(1000);
      });

      clearTimeoutSpy.mockRestore();
    });
  });

  describe('Alt+N shortcut', () => {
    it('should navigate to new item with Alt+N', () => {
      renderHook(() => useKeyboardShortcuts());

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'n',
            altKey: true,
            bubbles: true,
          })
        );
      });

      expect(mockPush).toHaveBeenCalledWith('/items/new');
    });
  });

  describe('disabled state', () => {
    it('should not trigger shortcuts when disabled', () => {
      renderHook(() => useKeyboardShortcuts({ enabled: false }));

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'k',
            ctrlKey: true,
            bubbles: true,
          })
        );
      });

      expect(mockPush).not.toHaveBeenCalled();
    });
  });

  describe('input focus handling', () => {
    it('should not trigger non-modifier shortcuts when input is focused', () => {
      renderHook(() => useKeyboardShortcuts());

      // Create and focus an input
      const input = document.createElement('input');
      document.body.appendChild(input);
      input.focus();

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'h', bubbles: true })
        );
      });

      expect(mockPush).not.toHaveBeenCalled();

      document.body.removeChild(input);
    });

    it('should trigger Ctrl shortcuts even when input is focused', () => {
      renderHook(() => useKeyboardShortcuts());

      // Create and focus an input
      const input = document.createElement('input');
      document.body.appendChild(input);
      input.focus();

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'k',
            ctrlKey: true,
            bubbles: true,
          })
        );
      });

      expect(mockPush).toHaveBeenCalledWith('/search');

      document.body.removeChild(input);
    });

    it('should not trigger shortcuts when textarea is focused', () => {
      renderHook(() => useKeyboardShortcuts());

      const textarea = document.createElement('textarea');
      document.body.appendChild(textarea);
      textarea.focus();

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      expect(mockPush).not.toHaveBeenCalled();

      document.body.removeChild(textarea);
    });

    it('should not trigger shortcuts when contenteditable is focused', () => {
      renderHook(() => useKeyboardShortcuts());

      const div = document.createElement('div');
      div.setAttribute('contenteditable', 'true');
      document.body.appendChild(div);
      div.focus();

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'g', bubbles: true })
        );
      });

      expect(mockPush).not.toHaveBeenCalled();

      document.body.removeChild(div);
    });
  });

  describe('custom shortcuts', () => {
    it('should support custom shortcuts via options', () => {
      const customHandler = jest.fn();
      renderHook(() =>
        useKeyboardShortcuts({
          customShortcuts: [
            {
              key: 'x',
              ctrlKey: true,
              description: 'Custom action',
              category: 'actions',
              handler: customHandler,
            },
          ],
        })
      );

      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'x',
            ctrlKey: true,
            bubbles: true,
          })
        );
      });

      expect(customHandler).toHaveBeenCalled();
    });
  });

  describe('setIsHelpOpen', () => {
    it('should toggle help dialog open state', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      expect(result.current.isHelpOpen).toBe(false);

      act(() => {
        result.current.setIsHelpOpen(true);
      });

      expect(result.current.isHelpOpen).toBe(true);

      act(() => {
        result.current.setIsHelpOpen(false);
      });

      expect(result.current.isHelpOpen).toBe(false);
    });
  });

  describe('getDisplayShortcuts', () => {
    it('should dedupe Mac/Windows shortcut variants', () => {
      const { result } = renderHook(() => useKeyboardShortcuts());

      // Should not have duplicate "Focus search" entries
      const searchShortcuts = result.current.shortcuts.filter(
        (s) => s.description === 'Focus search'
      );
      expect(searchShortcuts.length).toBe(1);
    });
  });
});

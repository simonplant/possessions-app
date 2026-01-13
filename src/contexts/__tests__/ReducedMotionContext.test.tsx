/**
 * @jest-environment jsdom
 */

/**
 * Tests for ReducedMotionContext
 *
 * A11-006: Reduced motion mode - Respect prefers-reduced-motion
 *
 * Tests the reduced motion context provider including:
 * - Provider initialization
 * - OS preference detection
 * - Manual preference override
 * - localStorage persistence
 * - data-reduce-motion attribute application
 */

import React from 'react';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import {
  ReducedMotionProvider,
  useReducedMotion,
  usePrefersReducedMotion,
} from '../ReducedMotionContext';

// Mock matchMedia with proper state management for useSyncExternalStore
let currentMatches = false;
const mediaQueryListeners: Array<() => void> = [];

const mockMatchMedia = (matches: boolean) => {
  currentMatches = matches;

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation((query: string) => ({
      get matches() {
        return currentMatches;
      },
      media: query,
      onchange: null,
      addEventListener: (event: string, cb: () => void) => {
        if (event === 'change') mediaQueryListeners.push(cb);
      },
      removeEventListener: (event: string, cb: () => void) => {
        const index = mediaQueryListeners.indexOf(cb);
        if (index > -1) mediaQueryListeners.splice(index, 1);
      },
      dispatchEvent: jest.fn(),
    })),
  });

  // Return function to simulate media query change
  return (newMatches: boolean) => {
    currentMatches = newMatches;
    // Notify all listeners (useSyncExternalStore will re-read the snapshot)
    mediaQueryListeners.forEach((cb) => cb());
  };
};

// Test component that uses the context
function TestConsumer() {
  const {
    prefersReducedMotion,
    preference,
    systemPrefersReducedMotion,
    setPreference,
  } = useReducedMotion();

  return (
    <div>
      <div data-testid="prefers-reduced-motion">{String(prefersReducedMotion)}</div>
      <div data-testid="preference">{preference}</div>
      <div data-testid="system-prefers">{String(systemPrefersReducedMotion)}</div>
      <button onClick={() => setPreference('system')}>Set System</button>
      <button onClick={() => setPreference('reduce')}>Set Reduce</button>
      <button onClick={() => setPreference('no-preference')}>Set No Preference</button>
    </div>
  );
}

// Test component that uses the simplified hook
function SimplifiedTestConsumer() {
  const prefersReducedMotion = usePrefersReducedMotion();

  return (
    <div data-testid="simplified-prefers">{String(prefersReducedMotion)}</div>
  );
}

describe('ReducedMotionContext', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    // Reset document attribute
    document.documentElement.removeAttribute('data-reduce-motion');
    // Clear media query listeners
    mediaQueryListeners.length = 0;
    // Default to no reduced motion preference
    mockMatchMedia(false);
  });

  describe('Provider initialization', () => {
    it('provides default values when no system preference or stored preference', () => {
      mockMatchMedia(false);

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      expect(screen.getByTestId('prefers-reduced-motion')).toHaveTextContent('false');
      expect(screen.getByTestId('preference')).toHaveTextContent('system');
      expect(screen.getByTestId('system-prefers')).toHaveTextContent('false');
    });

    it('detects OS prefers-reduced-motion setting', () => {
      mockMatchMedia(true);

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      expect(screen.getByTestId('system-prefers')).toHaveTextContent('true');
      expect(screen.getByTestId('prefers-reduced-motion')).toHaveTextContent('true');
    });

    it('loads stored preference from localStorage', () => {
      mockMatchMedia(false);
      localStorage.setItem('possessions-reduce-motion', 'reduce');

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      expect(screen.getByTestId('preference')).toHaveTextContent('reduce');
      expect(screen.getByTestId('prefers-reduced-motion')).toHaveTextContent('true');
    });
  });

  describe('Preference handling', () => {
    it('setPreference updates to "reduce" and saves to localStorage', async () => {
      mockMatchMedia(false);
      const user = userEvent.setup();

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      await user.click(screen.getByText('Set Reduce'));

      expect(screen.getByTestId('preference')).toHaveTextContent('reduce');
      expect(screen.getByTestId('prefers-reduced-motion')).toHaveTextContent('true');
      expect(localStorage.getItem('possessions-reduce-motion')).toBe('reduce');
    });

    it('setPreference to "system" removes localStorage item', async () => {
      mockMatchMedia(false);
      localStorage.setItem('possessions-reduce-motion', 'reduce');
      const user = userEvent.setup();

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      await user.click(screen.getByText('Set System'));

      expect(screen.getByTestId('preference')).toHaveTextContent('system');
      expect(localStorage.getItem('possessions-reduce-motion')).toBeNull();
    });

    it('setPreference to "no-preference" overrides OS setting', async () => {
      mockMatchMedia(true); // OS wants reduced motion
      const user = userEvent.setup();

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      // Initially should follow OS
      expect(screen.getByTestId('prefers-reduced-motion')).toHaveTextContent('true');

      await user.click(screen.getByText('Set No Preference'));

      expect(screen.getByTestId('preference')).toHaveTextContent('no-preference');
      expect(screen.getByTestId('prefers-reduced-motion')).toHaveTextContent('false');
      expect(localStorage.getItem('possessions-reduce-motion')).toBe('no-preference');
    });
  });

  describe('System preference changes', () => {
    it('responds to OS preference changes when preference is "system"', () => {
      const triggerMediaChange = mockMatchMedia(false);

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      expect(screen.getByTestId('system-prefers')).toHaveTextContent('false');

      // Simulate OS preference change
      act(() => {
        triggerMediaChange(true);
      });

      expect(screen.getByTestId('system-prefers')).toHaveTextContent('true');
      expect(screen.getByTestId('prefers-reduced-motion')).toHaveTextContent('true');
    });
  });

  describe('data-reduce-motion attribute', () => {
    it('applies data-reduce-motion attribute when preference is "reduce"', async () => {
      mockMatchMedia(false);
      const user = userEvent.setup();

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      expect(document.documentElement.getAttribute('data-reduce-motion')).toBeNull();

      await user.click(screen.getByText('Set Reduce'));

      expect(document.documentElement.getAttribute('data-reduce-motion')).toBe('true');
    });

    it('removes data-reduce-motion attribute when preference is not "reduce"', async () => {
      mockMatchMedia(false);
      localStorage.setItem('possessions-reduce-motion', 'reduce');
      const user = userEvent.setup();

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      // Should be set from stored preference
      expect(document.documentElement.getAttribute('data-reduce-motion')).toBe('true');

      await user.click(screen.getByText('Set System'));

      expect(document.documentElement.getAttribute('data-reduce-motion')).toBeNull();
    });

    it('does not apply attribute for OS preference (CSS handles it)', () => {
      mockMatchMedia(true); // OS wants reduced motion

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      // prefersReducedMotion should be true
      expect(screen.getByTestId('prefers-reduced-motion')).toHaveTextContent('true');
      // But attribute should not be set (CSS media query handles OS preference)
      expect(document.documentElement.getAttribute('data-reduce-motion')).toBeNull();
    });
  });

  describe('usePrefersReducedMotion hook', () => {
    it('returns boolean value matching prefersReducedMotion', () => {
      mockMatchMedia(true);

      render(
        <ReducedMotionProvider>
          <SimplifiedTestConsumer />
        </ReducedMotionProvider>
      );

      expect(screen.getByTestId('simplified-prefers')).toHaveTextContent('true');
    });

    it('returns false when no reduced motion preference', () => {
      mockMatchMedia(false);

      render(
        <ReducedMotionProvider>
          <SimplifiedTestConsumer />
        </ReducedMotionProvider>
      );

      expect(screen.getByTestId('simplified-prefers')).toHaveTextContent('false');
    });
  });

  describe('Error handling', () => {
    it('throws error when useReducedMotion is used outside provider', () => {
      // Suppress console.error for this test
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => {
        render(<TestConsumer />);
      }).toThrow('useReducedMotion must be used within a ReducedMotionProvider');

      consoleSpy.mockRestore();
    });
  });

  describe('Invalid localStorage values', () => {
    it('ignores invalid stored preference values', () => {
      mockMatchMedia(false);
      localStorage.setItem('possessions-reduce-motion', 'invalid-value');

      render(
        <ReducedMotionProvider>
          <TestConsumer />
        </ReducedMotionProvider>
      );

      // Should default to 'system' when stored value is invalid
      expect(screen.getByTestId('preference')).toHaveTextContent('system');
    });
  });
});

/**
 * @jest-environment jsdom
 */

/**
 * Tests for FontSizeContext
 *
 * A11-005: Text sizing options - User-controlled font scaling
 *
 * Tests the font size context provider including:
 * - Provider initialization
 * - Preference persistence in localStorage
 * - CSS custom property application
 * - Scale factor calculations
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import {
  FontSizeProvider,
  useFontSize,
} from '../FontSizeContext';

// Test component that uses the context
function TestConsumer() {
  const {
    preference,
    scaleFactor,
    currentSizeLabel,
    setPreference,
  } = useFontSize();

  return (
    <div>
      <div data-testid="preference">{preference}</div>
      <div data-testid="scale-factor">{scaleFactor}</div>
      <div data-testid="size-label">{currentSizeLabel}</div>
      <button onClick={() => setPreference('system')}>Set System</button>
      <button onClick={() => setPreference('small')}>Set Small</button>
      <button onClick={() => setPreference('medium')}>Set Medium</button>
      <button onClick={() => setPreference('large')}>Set Large</button>
      <button onClick={() => setPreference('x-large')}>Set X-Large</button>
    </div>
  );
}

describe('FontSizeContext', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    // Reset document styles and attributes
    document.documentElement.style.removeProperty('--font-scale');
    document.documentElement.removeAttribute('data-font-size');
  });

  describe('Provider initialization', () => {
    it('provides default values when no stored preference', () => {
      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      expect(screen.getByTestId('preference')).toHaveTextContent('system');
      expect(screen.getByTestId('scale-factor')).toHaveTextContent('1');
      expect(screen.getByTestId('size-label')).toHaveTextContent('System default');
    });

    it('loads stored preference from localStorage', () => {
      localStorage.setItem('possessions-font-size', 'large');

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      expect(screen.getByTestId('preference')).toHaveTextContent('large');
      expect(screen.getByTestId('scale-factor')).toHaveTextContent('1.25');
    });
  });

  describe('Scale factor calculations', () => {
    it('returns correct scale factor for small (87.5%)', async () => {
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      await user.click(screen.getByText('Set Small'));

      expect(screen.getByTestId('scale-factor')).toHaveTextContent('0.875');
    });

    it('returns correct scale factor for medium (100%)', async () => {
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      await user.click(screen.getByText('Set Medium'));

      expect(screen.getByTestId('scale-factor')).toHaveTextContent('1');
    });

    it('returns correct scale factor for large (125%)', async () => {
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      await user.click(screen.getByText('Set Large'));

      expect(screen.getByTestId('scale-factor')).toHaveTextContent('1.25');
    });

    it('returns correct scale factor for x-large (150%)', async () => {
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      await user.click(screen.getByText('Set X-Large'));

      expect(screen.getByTestId('scale-factor')).toHaveTextContent('1.5');
    });

    it('returns scale factor 1 for system', async () => {
      localStorage.setItem('possessions-font-size', 'large');
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      await user.click(screen.getByText('Set System'));

      expect(screen.getByTestId('scale-factor')).toHaveTextContent('1');
    });
  });

  describe('Preference handling', () => {
    it('setPreference updates and saves to localStorage', async () => {
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      await user.click(screen.getByText('Set Large'));

      expect(screen.getByTestId('preference')).toHaveTextContent('large');
      expect(localStorage.getItem('possessions-font-size')).toBe('large');
    });

    it('setPreference to "system" removes localStorage item', async () => {
      localStorage.setItem('possessions-font-size', 'large');
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      await user.click(screen.getByText('Set System'));

      expect(screen.getByTestId('preference')).toHaveTextContent('system');
      expect(localStorage.getItem('possessions-font-size')).toBeNull();
    });
  });

  describe('CSS custom property application', () => {
    it('applies --font-scale CSS custom property for non-system preference', async () => {
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      await user.click(screen.getByText('Set Large'));

      expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1.25');
    });

    it('applies data-font-size attribute for non-system preference', async () => {
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      await user.click(screen.getByText('Set X-Large'));

      expect(document.documentElement.getAttribute('data-font-size')).toBe('x-large');
    });

    it('removes CSS custom property for system preference', async () => {
      localStorage.setItem('possessions-font-size', 'large');
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      // Should be set from stored preference
      expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1.25');

      await user.click(screen.getByText('Set System'));

      expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('');
    });

    it('removes data-font-size attribute for system preference', async () => {
      localStorage.setItem('possessions-font-size', 'large');
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      expect(document.documentElement.getAttribute('data-font-size')).toBe('large');

      await user.click(screen.getByText('Set System'));

      expect(document.documentElement.getAttribute('data-font-size')).toBeNull();
    });
  });

  describe('Size labels', () => {
    it('provides correct label for each preference', async () => {
      const user = userEvent.setup();

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      expect(screen.getByTestId('size-label')).toHaveTextContent('System default');

      await user.click(screen.getByText('Set Small'));
      expect(screen.getByTestId('size-label')).toHaveTextContent('Small (87.5%)');

      await user.click(screen.getByText('Set Medium'));
      expect(screen.getByTestId('size-label')).toHaveTextContent('Medium (100%)');

      await user.click(screen.getByText('Set Large'));
      expect(screen.getByTestId('size-label')).toHaveTextContent('Large (125%)');

      await user.click(screen.getByText('Set X-Large'));
      expect(screen.getByTestId('size-label')).toHaveTextContent('Extra large (150%)');
    });
  });

  describe('Error handling', () => {
    it('throws error when useFontSize is used outside provider', () => {
      // Suppress console.error for this test
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => {
        render(<TestConsumer />);
      }).toThrow('useFontSize must be used within a FontSizeProvider');

      consoleSpy.mockRestore();
    });
  });

  describe('Invalid localStorage values', () => {
    it('ignores invalid stored preference values', () => {
      localStorage.setItem('possessions-font-size', 'invalid-value');

      render(
        <FontSizeProvider>
          <TestConsumer />
        </FontSizeProvider>
      );

      // Should default to 'system' when stored value is invalid
      expect(screen.getByTestId('preference')).toHaveTextContent('system');
    });
  });
});

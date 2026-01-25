/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import {
  UserPreferencesProvider,
  useUserPreferences,
  useDashboardDensity,
  calculateDashboardDensity,
  DASHBOARD_DENSITY_THRESHOLDS,
} from '../UserPreferencesContext';

// Mock localStorage with proper state reset
const localStorageStore: Record<string, string> = {};

function clearLocalStorageStore() {
  for (const key of Object.keys(localStorageStore)) {
    delete localStorageStore[key];
  }
}

const mockLocalStorage = {
  getItem: jest.fn((key: string) => localStorageStore[key] || null),
  setItem: jest.fn((key: string, value: string) => {
    localStorageStore[key] = value;
  }),
  removeItem: jest.fn((key: string) => {
    delete localStorageStore[key];
  }),
  clear: jest.fn(() => {
    clearLocalStorageStore();
  }),
};

Object.defineProperty(window, 'localStorage', {
  value: mockLocalStorage,
});

// Global beforeEach to clear storage between all tests
beforeEach(() => {
  clearLocalStorageStore();
  jest.clearAllMocks();
});

// Test component that uses the context
function TestConsumer() {
  const {
    powerUserMode,
    hasSetPreference,
    dashboardDensity,
    enablePowerUserMode,
    disablePowerUserMode,
    togglePowerUserMode,
    setDashboardDensity,
    getEffectiveDashboardDensity,
  } = useUserPreferences();

  return (
    <div>
      <div data-testid="power-user-mode">{String(powerUserMode)}</div>
      <div data-testid="has-set-preference">{String(hasSetPreference)}</div>
      <div data-testid="dashboard-density">{dashboardDensity}</div>
      <div data-testid="effective-density-5">{getEffectiveDashboardDensity(5)}</div>
      <div data-testid="effective-density-25">{getEffectiveDashboardDensity(25)}</div>
      <div data-testid="effective-density-100">{getEffectiveDashboardDensity(100)}</div>
      <button onClick={enablePowerUserMode} data-testid="enable-power-user">
        Enable Power User
      </button>
      <button onClick={disablePowerUserMode} data-testid="disable-power-user">
        Disable Power User
      </button>
      <button onClick={togglePowerUserMode} data-testid="toggle-power-user">
        Toggle Power User
      </button>
      <button onClick={() => setDashboardDensity('simple')} data-testid="set-simple">
        Set Simple
      </button>
      <button onClick={() => setDashboardDensity('standard')} data-testid="set-standard">
        Set Standard
      </button>
      <button onClick={() => setDashboardDensity('full')} data-testid="set-full">
        Set Full
      </button>
      <button onClick={() => setDashboardDensity('auto')} data-testid="set-auto">
        Set Auto
      </button>
    </div>
  );
}

describe('UserPreferencesContext', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
    jest.clearAllMocks();
  });

  describe('calculateDashboardDensity', () => {
    it('returns simple for < 10 items', () => {
      expect(calculateDashboardDensity(0)).toBe('simple');
      expect(calculateDashboardDensity(5)).toBe('simple');
      expect(calculateDashboardDensity(9)).toBe('simple');
    });

    it('returns standard for 10-49 items', () => {
      expect(calculateDashboardDensity(10)).toBe('standard');
      expect(calculateDashboardDensity(25)).toBe('standard');
      expect(calculateDashboardDensity(49)).toBe('standard');
    });

    it('returns full for 50+ items', () => {
      expect(calculateDashboardDensity(50)).toBe('full');
      expect(calculateDashboardDensity(100)).toBe('full');
      expect(calculateDashboardDensity(1000)).toBe('full');
    });
  });

  describe('DASHBOARD_DENSITY_THRESHOLDS', () => {
    it('has correct threshold values', () => {
      expect(DASHBOARD_DENSITY_THRESHOLDS.simple).toBe(10);
      expect(DASHBOARD_DENSITY_THRESHOLDS.standard).toBe(50);
    });
  });

  describe('UserPreferencesProvider', () => {
    it('provides default values', () => {
      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      expect(screen.getByTestId('power-user-mode')).toHaveTextContent('false');
      expect(screen.getByTestId('has-set-preference')).toHaveTextContent('false');
      expect(screen.getByTestId('dashboard-density')).toHaveTextContent('auto');
    });

    it('calculates effective density based on item count when auto', () => {
      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      expect(screen.getByTestId('effective-density-5')).toHaveTextContent('simple');
      expect(screen.getByTestId('effective-density-25')).toHaveTextContent('standard');
      expect(screen.getByTestId('effective-density-100')).toHaveTextContent('full');
    });

    it('allows setting dashboard density to simple', async () => {
      const user = userEvent.setup();

      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      await user.click(screen.getByTestId('set-simple'));

      expect(screen.getByTestId('dashboard-density')).toHaveTextContent('simple');
      // When explicit, effective density should match regardless of item count
      expect(screen.getByTestId('effective-density-100')).toHaveTextContent('simple');
    });

    it('allows setting dashboard density to standard', async () => {
      const user = userEvent.setup();

      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      await user.click(screen.getByTestId('set-standard'));

      expect(screen.getByTestId('dashboard-density')).toHaveTextContent('standard');
      expect(screen.getByTestId('effective-density-5')).toHaveTextContent('standard');
    });

    it('allows setting dashboard density to full', async () => {
      const user = userEvent.setup();

      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      await user.click(screen.getByTestId('set-full'));

      expect(screen.getByTestId('dashboard-density')).toHaveTextContent('full');
      expect(screen.getByTestId('effective-density-5')).toHaveTextContent('full');
    });

    it('allows resetting dashboard density to auto', async () => {
      const user = userEvent.setup();

      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      // First set to full
      await user.click(screen.getByTestId('set-full'));
      expect(screen.getByTestId('effective-density-5')).toHaveTextContent('full');

      // Then reset to auto
      await user.click(screen.getByTestId('set-auto'));
      expect(screen.getByTestId('dashboard-density')).toHaveTextContent('auto');
      expect(screen.getByTestId('effective-density-5')).toHaveTextContent('simple');
    });

    it('persists dashboard density to localStorage', async () => {
      const user = userEvent.setup();

      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      await user.click(screen.getByTestId('set-standard'));

      expect(mockLocalStorage.setItem).toHaveBeenCalled();
      const savedValue = JSON.parse(
        mockLocalStorage.setItem.mock.calls[mockLocalStorage.setItem.mock.calls.length - 1][1]
      );
      expect(savedValue.dashboardDensity).toBe('standard');
    });

    it('loads dashboard density from localStorage', () => {
      mockLocalStorage.getItem.mockReturnValue(
        JSON.stringify({
          powerUserMode: false,
          hasSetPreference: false,
          dashboardDensity: 'full',
        })
      );

      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      expect(screen.getByTestId('dashboard-density')).toHaveTextContent('full');
    });

    it('enables power user mode', async () => {
      const user = userEvent.setup();

      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      await user.click(screen.getByTestId('enable-power-user'));

      expect(screen.getByTestId('power-user-mode')).toHaveTextContent('true');
      expect(screen.getByTestId('has-set-preference')).toHaveTextContent('true');
    });

    it('disables power user mode', async () => {
      const user = userEvent.setup();

      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      await user.click(screen.getByTestId('enable-power-user'));
      await user.click(screen.getByTestId('disable-power-user'));

      expect(screen.getByTestId('power-user-mode')).toHaveTextContent('false');
    });

    it('toggles power user mode', async () => {
      const user = userEvent.setup();

      render(
        <UserPreferencesProvider>
          <TestConsumer />
        </UserPreferencesProvider>
      );

      await user.click(screen.getByTestId('toggle-power-user'));
      expect(screen.getByTestId('power-user-mode')).toHaveTextContent('true');

      await user.click(screen.getByTestId('toggle-power-user'));
      expect(screen.getByTestId('power-user-mode')).toHaveTextContent('false');
    });
  });
});

describe('useDashboardDensity hook', () => {
  function DensityTestConsumer() {
    const { dashboardDensity, setDashboardDensity, getEffectiveDashboardDensity } =
      useDashboardDensity();

    return (
      <div>
        <div data-testid="density">{dashboardDensity}</div>
        <div data-testid="effective-10">{getEffectiveDashboardDensity(10)}</div>
        <button onClick={() => setDashboardDensity('full')} data-testid="set-full">
          Set Full
        </button>
        <button onClick={() => setDashboardDensity('auto')} data-testid="set-auto">
          Set Auto
        </button>
      </div>
    );
  }

  beforeEach(() => {
    clearLocalStorageStore();
    jest.clearAllMocks();
  });

  it('allows setting and reading density through the hook', async () => {
    const user = userEvent.setup();

    render(
      <UserPreferencesProvider>
        <DensityTestConsumer />
      </UserPreferencesProvider>
    );

    // Set to full
    await user.click(screen.getByTestId('set-full'));
    expect(screen.getByTestId('density')).toHaveTextContent('full');

    // Reset to auto
    await user.click(screen.getByTestId('set-auto'));
    expect(screen.getByTestId('density')).toHaveTextContent('auto');
    // In auto mode, 10 items = standard density
    expect(screen.getByTestId('effective-10')).toHaveTextContent('standard');
  });
});

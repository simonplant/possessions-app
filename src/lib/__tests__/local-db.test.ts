/**
 * @jest-environment jsdom
 */

import {
  generateLocalId,
  isLocalModeEnabled,
  enableLocalMode,
  disableLocalMode,
  getLocalModeFirstUseDate,
  shouldShowSyncPrompt,
  LOCAL_MODE_KEY,
  LOCAL_MODE_FIRST_USE_KEY,
  LOCAL_USER_KEY,
} from '../local-db';

// Mock crypto.randomUUID
const mockRandomUUID = jest.fn(() => 'mock-uuid-12345678');
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: mockRandomUUID,
  },
});

describe('local-db', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    jest.clearAllMocks();
  });

  describe('generateLocalId', () => {
    it('generates a UUID using crypto.randomUUID', () => {
      const id = generateLocalId();
      expect(id).toBe('mock-uuid-12345678');
      expect(mockRandomUUID).toHaveBeenCalled();
    });
  });

  describe('isLocalModeEnabled', () => {
    it('returns false when local mode is not set', () => {
      expect(isLocalModeEnabled()).toBe(false);
    });

    it('returns true when local mode is enabled', () => {
      localStorage.setItem(LOCAL_MODE_KEY, 'true');
      expect(isLocalModeEnabled()).toBe(true);
    });

    it('returns false when local mode is set to false', () => {
      localStorage.setItem(LOCAL_MODE_KEY, 'false');
      expect(isLocalModeEnabled()).toBe(false);
    });
  });

  describe('enableLocalMode', () => {
    it('sets local mode to true in localStorage', () => {
      enableLocalMode();
      expect(localStorage.getItem(LOCAL_MODE_KEY)).toBe('true');
    });
  });

  describe('disableLocalMode', () => {
    it('removes local mode from localStorage', () => {
      localStorage.setItem(LOCAL_MODE_KEY, 'true');
      disableLocalMode();
      expect(localStorage.getItem(LOCAL_MODE_KEY)).toBeNull();
    });
  });

  describe('getLocalModeFirstUseDate', () => {
    it('returns null when first use date is not set', () => {
      expect(getLocalModeFirstUseDate()).toBeNull();
    });

    it('returns a Date object when first use date is set', () => {
      const testDate = new Date('2026-01-01T00:00:00Z');
      localStorage.setItem(LOCAL_MODE_FIRST_USE_KEY, testDate.toISOString());

      const result = getLocalModeFirstUseDate();
      expect(result).toBeInstanceOf(Date);
      expect(result?.toISOString()).toBe(testDate.toISOString());
    });
  });

  describe('shouldShowSyncPrompt', () => {
    it('returns false when first use date is not set', () => {
      expect(shouldShowSyncPrompt()).toBe(false);
    });

    it('returns false when less than 7 days have passed', () => {
      const recentDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000); // 3 days ago
      localStorage.setItem(LOCAL_MODE_FIRST_USE_KEY, recentDate.toISOString());

      expect(shouldShowSyncPrompt()).toBe(false);
    });

    it('returns true when 7 or more days have passed', () => {
      const oldDate = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000); // 8 days ago
      localStorage.setItem(LOCAL_MODE_FIRST_USE_KEY, oldDate.toISOString());

      expect(shouldShowSyncPrompt()).toBe(true);
    });

    it('returns true when exactly 7 days have passed', () => {
      const exactlySevenDays = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      localStorage.setItem(LOCAL_MODE_FIRST_USE_KEY, exactlySevenDays.toISOString());

      expect(shouldShowSyncPrompt()).toBe(true);
    });
  });

  describe('localStorage keys', () => {
    it('has correct key for local user', () => {
      expect(LOCAL_USER_KEY).toBe('local-user-id');
    });

    it('has correct key for local mode', () => {
      expect(LOCAL_MODE_KEY).toBe('local-mode-enabled');
    });

    it('has correct key for first use date', () => {
      expect(LOCAL_MODE_FIRST_USE_KEY).toBe('local-mode-first-use');
    });
  });
});

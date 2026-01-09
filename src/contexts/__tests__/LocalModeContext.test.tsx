/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LocalModeProvider, useLocalMode } from '../LocalModeContext';
import * as localDb from '@/lib/local-db';

// Mock the local-db module
jest.mock('@/lib/local-db', () => ({
  isLocalModeEnabled: jest.fn(),
  enableLocalMode: jest.fn(),
  disableLocalMode: jest.fn(),
  getOrCreateLocalUser: jest.fn(),
  shouldShowSyncPrompt: jest.fn(),
  getLocalModeStats: jest.fn(),
}));

// Mock localStorage
const mockLocalStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn((key: string) => store[key] || null),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
    }),
    clear: jest.fn(() => {
      store = {};
    }),
  };
})();

Object.defineProperty(window, 'localStorage', {
  value: mockLocalStorage,
});

// Test component that uses the context
function TestConsumer() {
  const { isLocalMode, isLoading, localUser, showSyncPrompt, stats } = useLocalMode();

  return (
    <div>
      <div data-testid="is-local-mode">{String(isLocalMode)}</div>
      <div data-testid="is-loading">{String(isLoading)}</div>
      <div data-testid="local-user">{localUser?.name || 'null'}</div>
      <div data-testid="show-sync-prompt">{String(showSyncPrompt)}</div>
      <div data-testid="stats">{stats ? JSON.stringify(stats) : 'null'}</div>
    </div>
  );
}

describe('LocalModeContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLocalStorage.clear();

    // Default mock implementations
    (localDb.isLocalModeEnabled as jest.Mock).mockReturnValue(false);
    (localDb.getOrCreateLocalUser as jest.Mock).mockResolvedValue(null);
    (localDb.shouldShowSyncPrompt as jest.Mock).mockReturnValue(false);
    (localDb.getLocalModeStats as jest.Mock).mockResolvedValue(null);
  });

  describe('LocalModeProvider', () => {
    it('renders children', () => {
      render(
        <LocalModeProvider>
          <div data-testid="child">Child content</div>
        </LocalModeProvider>
      );

      expect(screen.getByTestId('child')).toBeInTheDocument();
    });

    it('provides context values', async () => {
      render(
        <LocalModeProvider>
          <TestConsumer />
        </LocalModeProvider>
      );

      // Wait for loading to complete
      await waitFor(() => {
        expect(screen.getByTestId('is-loading')).toHaveTextContent('false');
      });

      expect(screen.getByTestId('is-local-mode')).toHaveTextContent('false');
      expect(screen.getByTestId('local-user')).toHaveTextContent('null');
    });

    it('initializes with local mode enabled when stored', async () => {
      const mockUser = { id: 'test-user-123', name: 'Test User', createdAt: new Date() };

      (localDb.isLocalModeEnabled as jest.Mock).mockReturnValue(true);
      (localDb.getOrCreateLocalUser as jest.Mock).mockResolvedValue(mockUser);
      (localDb.getLocalModeStats as jest.Mock).mockResolvedValue({
        itemCount: 5,
        propertyCount: 2,
        containerCount: 3,
        firstUseDate: new Date('2026-01-01'),
      });

      render(
        <LocalModeProvider>
          <TestConsumer />
        </LocalModeProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('is-loading')).toHaveTextContent('false');
      });

      expect(screen.getByTestId('is-local-mode')).toHaveTextContent('true');
      expect(screen.getByTestId('local-user')).toHaveTextContent('Test User');
    });

    it('shows sync prompt after 7 days in local mode', async () => {
      const mockUser = { id: 'test-user-123', name: 'Test User', createdAt: new Date() };

      (localDb.isLocalModeEnabled as jest.Mock).mockReturnValue(true);
      (localDb.getOrCreateLocalUser as jest.Mock).mockResolvedValue(mockUser);
      (localDb.shouldShowSyncPrompt as jest.Mock).mockReturnValue(true);
      (localDb.getLocalModeStats as jest.Mock).mockResolvedValue({
        itemCount: 10,
        propertyCount: 3,
        containerCount: 5,
        firstUseDate: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
      });

      render(
        <LocalModeProvider>
          <TestConsumer />
        </LocalModeProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('is-loading')).toHaveTextContent('false');
      });

      expect(screen.getByTestId('show-sync-prompt')).toHaveTextContent('true');
    });

    it('does not show sync prompt when dismissed', async () => {
      const mockUser = { id: 'test-user-123', name: 'Test User', createdAt: new Date() };

      (localDb.isLocalModeEnabled as jest.Mock).mockReturnValue(true);
      (localDb.getOrCreateLocalUser as jest.Mock).mockResolvedValue(mockUser);
      (localDb.shouldShowSyncPrompt as jest.Mock).mockReturnValue(true);
      (localDb.getLocalModeStats as jest.Mock).mockResolvedValue(null);

      // Simulate dismissed state
      mockLocalStorage.getItem.mockImplementation((key) => {
        if (key === 'sync-prompt-dismissed') return 'true';
        return null;
      });

      render(
        <LocalModeProvider>
          <TestConsumer />
        </LocalModeProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('is-loading')).toHaveTextContent('false');
      });

      expect(screen.getByTestId('show-sync-prompt')).toHaveTextContent('false');
    });
  });

  describe('useLocalMode hook', () => {
    it('throws error when used outside provider', () => {
      // Suppress console error for this test
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => {
        render(<TestConsumer />);
      }).toThrow('useLocalMode must be used within a LocalModeProvider');

      consoleSpy.mockRestore();
    });
  });
});

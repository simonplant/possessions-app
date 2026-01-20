'use client';

/**
 * Local Mode Context
 *
 * Provides authentication state for local-only mode, allowing
 * the app to function without server-side authentication.
 */

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  getOrCreateLocalUser,
  isLocalModeEnabled,
  enableLocalMode,
  disableLocalMode,
  shouldShowSyncPrompt,
  getLocalModeStats,
  type LocalUser,
} from '@/lib/local-db';

interface LocalModeContextValue {
  // Mode state
  isLocalMode: boolean;
  isLoading: boolean;

  // User info (when in local mode)
  localUser: LocalUser | null;

  // Actions
  enterLocalMode: () => Promise<void>;
  exitLocalMode: () => void;

  // Sync prompt
  showSyncPrompt: boolean;
  dismissSyncPrompt: () => void;

  // Stats
  stats: {
    itemCount: number;
    locationCount: number;
    containerCount: number;
    firstUseDate: Date | null;
  } | null;
  refreshStats: () => Promise<void>;
}

const LocalModeContext = createContext<LocalModeContextValue | null>(null);

const SYNC_PROMPT_DISMISSED_KEY = 'sync-prompt-dismissed';

export function LocalModeProvider({ children }: { children: React.ReactNode }) {
  const [isLocalMode, setIsLocalMode] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [localUser, setLocalUser] = useState<LocalUser | null>(null);
  const [showSyncPrompt, setShowSyncPrompt] = useState(false);
  const [stats, setStats] = useState<LocalModeContextValue['stats']>(null);

  // Initialize on mount
  useEffect(() => {
    const init = async () => {
      const localModeEnabled = isLocalModeEnabled();
      setIsLocalMode(localModeEnabled);

      if (localModeEnabled) {
        const user = await getOrCreateLocalUser();
        setLocalUser(user);

        // Check for sync prompt
        const dismissed = localStorage.getItem(SYNC_PROMPT_DISMISSED_KEY);
        if (!dismissed && shouldShowSyncPrompt()) {
          setShowSyncPrompt(true);
        }

        // Load stats
        const localStats = await getLocalModeStats();
        setStats(localStats);
      }

      setIsLoading(false);
    };

    init();
  }, []);

  const enterLocalMode = useCallback(async () => {
    enableLocalMode();
    const user = await getOrCreateLocalUser();
    setLocalUser(user);
    setIsLocalMode(true);

    const localStats = await getLocalModeStats();
    setStats(localStats);
  }, []);

  const exitLocalMode = useCallback(() => {
    disableLocalMode();
    setLocalUser(null);
    setIsLocalMode(false);
    setStats(null);
  }, []);

  const dismissSyncPrompt = useCallback(() => {
    setShowSyncPrompt(false);
    localStorage.setItem(SYNC_PROMPT_DISMISSED_KEY, 'true');
  }, []);

  const refreshStats = useCallback(async () => {
    if (isLocalMode) {
      const localStats = await getLocalModeStats();
      setStats(localStats);
    }
  }, [isLocalMode]);

  const value: LocalModeContextValue = {
    isLocalMode,
    isLoading,
    localUser,
    enterLocalMode,
    exitLocalMode,
    showSyncPrompt,
    dismissSyncPrompt,
    stats,
    refreshStats,
  };

  return <LocalModeContext.Provider value={value}>{children}</LocalModeContext.Provider>;
}

export function useLocalMode() {
  const context = useContext(LocalModeContext);
  if (!context) {
    throw new Error('useLocalMode must be used within a LocalModeProvider');
  }
  return context;
}

/**
 * Hook to get the current user ID (from session or local mode)
 * Returns null if neither is available
 */
export function useUserId(sessionUserId?: string): string | null {
  const { isLocalMode, localUser } = useLocalMode();

  if (sessionUserId) {
    return sessionUserId;
  }

  if (isLocalMode && localUser) {
    return localUser.id;
  }

  return null;
}

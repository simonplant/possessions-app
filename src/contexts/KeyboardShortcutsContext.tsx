'use client';

import * as React from 'react';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { KeyboardShortcutsHelp } from '@/components/KeyboardShortcutsHelp';

interface KeyboardShortcutsContextValue {
  /** Open the keyboard shortcuts help dialog */
  openHelp: () => void;
  /** Close the keyboard shortcuts help dialog */
  closeHelp: () => void;
  /** Whether the help dialog is open */
  isHelpOpen: boolean;
}

const KeyboardShortcutsContext = React.createContext<KeyboardShortcutsContextValue | null>(null);

export function useKeyboardShortcutsContext() {
  const context = React.useContext(KeyboardShortcutsContext);
  if (!context) {
    throw new Error('useKeyboardShortcutsContext must be used within KeyboardShortcutsProvider');
  }
  return context;
}

interface KeyboardShortcutsProviderProps {
  children: React.ReactNode;
}

/**
 * Provider component that enables global keyboard shortcuts throughout the app.
 * Includes the keyboard shortcuts help dialog.
 */
export function KeyboardShortcutsProvider({ children }: KeyboardShortcutsProviderProps) {
  const { isHelpOpen, setIsHelpOpen } = useKeyboardShortcuts();

  const value = React.useMemo(
    () => ({
      openHelp: () => setIsHelpOpen(true),
      closeHelp: () => setIsHelpOpen(false),
      isHelpOpen,
    }),
    [isHelpOpen, setIsHelpOpen]
  );

  return (
    <KeyboardShortcutsContext.Provider value={value}>
      {children}
      <KeyboardShortcutsHelp open={isHelpOpen} onOpenChange={setIsHelpOpen} />
    </KeyboardShortcutsContext.Provider>
  );
}

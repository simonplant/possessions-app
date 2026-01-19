'use client';

import { useEffect, useCallback, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';

export interface KeyboardShortcut {
  /** Keyboard key (e.g., 'k', 'Escape', 'Enter') */
  key: string;
  /** Modifier keys */
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  /** Description for help dialog */
  description: string;
  /** Category for grouping in help dialog */
  category: 'navigation' | 'actions' | 'modals' | 'general';
  /** Handler function */
  handler: () => void;
  /** Whether shortcut is enabled */
  enabled?: boolean;
}

interface UseKeyboardShortcutsOptions {
  /** Whether to enable shortcuts globally */
  enabled?: boolean;
  /** Additional custom shortcuts */
  customShortcuts?: KeyboardShortcut[];
}

/**
 * Global keyboard shortcuts for the application.
 * Follows WCAG 2.1 guidelines for keyboard accessibility.
 *
 * Default shortcuts:
 * - Ctrl/Cmd + K: Focus search
 * - Ctrl/Cmd + /: Show keyboard shortcuts help
 * - g then h: Go to home
 * - g then i: Go to items
 * - g then p: Go to properties
 * - g then c: Go to containers
 * - g then s: Go to settings
 * - Escape: Close modals/dialogs (handled by Radix UI)
 */
export function useKeyboardShortcuts(options: UseKeyboardShortcutsOptions = {}) {
  const { enabled = true, customShortcuts = [] } = options;
  const router = useRouter();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const pendingKeyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Focus search input
  const focusSearch = useCallback(() => {
    // Try to focus the search input on the current page
    const searchInput = document.querySelector<HTMLInputElement>(
      'input[type="search"], input[aria-label="Search inventory"]'
    );
    if (searchInput) {
      searchInput.focus();
      return;
    }
    // Navigate to search page if no search input on current page
    router.push('/search');
  }, [router]);

  // Navigation shortcuts
  const goToHome = useCallback(() => router.push('/'), [router]);
  const goToItems = useCallback(() => router.push('/items'), [router]);
  const goToBuildings = useCallback(() => router.push('/buildings'), [router]);
  const goToContainers = useCallback(() => router.push('/containers'), [router]);
  const goToSettings = useCallback(() => router.push('/settings'), [router]);
  const goToNewItem = useCallback(() => router.push('/items/new'), [router]);

  // Define all shortcuts with their metadata
  const shortcuts: KeyboardShortcut[] = useMemo(
    () => [
      // Search
      {
        key: 'k',
        ctrlKey: true,
        description: 'Focus search',
        category: 'navigation',
        handler: focusSearch,
      },
      {
        key: 'k',
        metaKey: true,
        description: 'Focus search (Mac)',
        category: 'navigation',
        handler: focusSearch,
      },
      // Help dialog
      {
        key: '/',
        ctrlKey: true,
        description: 'Show keyboard shortcuts',
        category: 'general',
        handler: () => setIsHelpOpen(true),
      },
      {
        key: '/',
        metaKey: true,
        description: 'Show keyboard shortcuts (Mac)',
        category: 'general',
        handler: () => setIsHelpOpen(true),
      },
      {
        key: '?',
        shiftKey: true,
        description: 'Show keyboard shortcuts',
        category: 'general',
        handler: () => setIsHelpOpen(true),
      },
      // Quick add
      {
        key: 'n',
        altKey: true,
        description: 'New item',
        category: 'actions',
        handler: goToNewItem,
      },
      // Custom shortcuts
      ...customShortcuts,
    ],
    [focusSearch, goToNewItem, customShortcuts]
  );

  // Check if input or editable element is focused
  const isEditableElementFocused = useCallback(() => {
    const activeElement = document.activeElement;
    if (!activeElement) return false;

    const tagName = activeElement.tagName.toLowerCase();
    if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
      return true;
    }
    if (activeElement.getAttribute('contenteditable') === 'true') {
      return true;
    }
    if (activeElement.getAttribute('role') === 'textbox') {
      return true;
    }
    return false;
  }, []);

  // Handle keyboard events
  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (!enabled) return;

      // Don't handle shortcuts when typing in inputs (except for Escape and specific Ctrl/Cmd shortcuts)
      const isTyping = isEditableElementFocused();
      const isModifierShortcut = event.ctrlKey || event.metaKey;

      // Handle "g" prefix shortcuts (go to)
      if (!isTyping && pendingKey === 'g') {
        setPendingKey(null);
        switch (event.key.toLowerCase()) {
          case 'h':
            event.preventDefault();
            goToHome();
            return;
          case 'i':
            event.preventDefault();
            goToItems();
            return;
          case 'p':
            event.preventDefault();
            goToBuildings();
            return;
          case 'c':
            event.preventDefault();
            goToContainers();
            return;
          case 's':
            event.preventDefault();
            goToSettings();
            return;
        }
      }

      // Set pending key for two-key shortcuts
      if (!isTyping && event.key.toLowerCase() === 'g' && !event.ctrlKey && !event.metaKey) {
        // Clear previous timeout before starting a new one
        if (pendingKeyTimeoutRef.current) {
          clearTimeout(pendingKeyTimeoutRef.current);
        }
        setPendingKey('g');
        // Clear pending key after 1 second
        pendingKeyTimeoutRef.current = setTimeout(() => {
          setPendingKey(null);
          pendingKeyTimeoutRef.current = null;
        }, 1000);
        return;
      }

      // Handle single-key shortcuts (only when not typing or with modifiers)
      if (isTyping && !isModifierShortcut) return;

      for (const shortcut of shortcuts) {
        const keyMatch = event.key.toLowerCase() === shortcut.key.toLowerCase();
        const ctrlMatch = !!shortcut.ctrlKey === event.ctrlKey;
        const metaMatch = !!shortcut.metaKey === event.metaKey;
        const altMatch = !!shortcut.altKey === event.altKey;
        const shiftMatch = shortcut.shiftKey === undefined || !!shortcut.shiftKey === event.shiftKey;

        if (keyMatch && ctrlMatch && metaMatch && altMatch && shiftMatch) {
          if (shortcut.enabled !== false) {
            event.preventDefault();
            shortcut.handler();
            return;
          }
        }
      }
    },
    [
      enabled,
      shortcuts,
      pendingKey,
      isEditableElementFocused,
      goToHome,
      goToItems,
      goToBuildings,
      goToContainers,
      goToSettings,
    ]
  );

  useEffect(() => {
    if (enabled) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [enabled, handleKeyDown]);

  // Clean up timeout on unmount to prevent state updates on unmounted components
  useEffect(() => {
    return () => {
      if (pendingKeyTimeoutRef.current) {
        clearTimeout(pendingKeyTimeoutRef.current);
        pendingKeyTimeoutRef.current = null;
      }
    };
  }, []);

  // Get unique shortcuts for display (dedupe Mac/Windows variants)
  const getDisplayShortcuts = useCallback(() => {
    const displayed = new Map<string, KeyboardShortcut>();
    for (const shortcut of shortcuts) {
      // Skip Mac-specific variants for display (show Ctrl version)
      if (shortcut.metaKey && !shortcut.ctrlKey) continue;
      const key = `${shortcut.category}-${shortcut.description}`;
      if (!displayed.has(key)) {
        displayed.set(key, shortcut);
      }
    }
    return Array.from(displayed.values());
  }, [shortcuts]);

  // Navigation shortcuts for help dialog
  const navigationShortcuts: Array<{ keys: string[]; description: string }> = [
    { keys: ['g', 'h'], description: 'Go to Home' },
    { keys: ['g', 'i'], description: 'Go to Items' },
    { keys: ['g', 'p'], description: 'Go to Buildings' },
    { keys: ['g', 'c'], description: 'Go to Containers' },
    { keys: ['g', 's'], description: 'Go to Settings' },
  ];

  return {
    isHelpOpen,
    setIsHelpOpen,
    shortcuts: getDisplayShortcuts(),
    navigationShortcuts,
    pendingKey,
  };
}

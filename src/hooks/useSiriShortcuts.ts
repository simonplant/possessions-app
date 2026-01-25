/**
 * Hook for Siri Shortcuts integration
 *
 * Provides React components with access to Siri Shortcuts features
 * for iOS automation and voice commands.
 *
 * AGENT-004: Siri Shortcuts - iOS automation integration
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import type {
  ShortcutType,
  ShortcutTemplate,
  FindItemResult,
  StorageSummaryResult,
} from '@/services/siri-shortcuts';

/**
 * Siri Shortcuts hook state
 */
export interface UseSiriShortcutsState {
  /** Whether Siri Shortcuts are available (iOS only) */
  isAvailable: boolean;
  /** Whether the hook has finished initializing */
  isReady: boolean;
  /** Whether a shortcut operation is in progress */
  isLoading: boolean;
  /** Error message if the last operation failed */
  error: string | null;
  /** Available shortcut templates */
  templates: ShortcutTemplate[];
  /** Donate a shortcut to iOS Shortcuts app */
  donateShortcut: (
    type: ShortcutType,
    title: string,
    phrase: string,
    parameters?: Record<string, string>
  ) => Promise<boolean>;
  /** Execute "Where is X?" shortcut */
  findItem: (itemName: string) => Promise<FindItemResult | null>;
  /** Execute "What's in my storage?" shortcut */
  getStorageSummary: () => Promise<StorageSummaryResult | null>;
  /** Get suggested shortcuts for donation */
  getSuggestedShortcuts: () => Array<{
    type: ShortcutType;
    title: string;
    suggestedPhrase: string;
  }>;
}

/**
 * Hook for Siri Shortcuts integration
 *
 * @example
 * ```tsx
 * function ShortcutsSettings() {
 *   const { isAvailable, templates, donateShortcut } = useSiriShortcuts();
 *
 *   if (!isAvailable) {
 *     return <p>Siri Shortcuts are only available on iOS</p>;
 *   }
 *
 *   return (
 *     <ul>
 *       {templates.map((template) => (
 *         <li key={template.type}>
 *           <button onClick={() => donateShortcut(template.type, template.title, template.suggestedPhrase)}>
 *             Add "{template.title}" to Siri
 *           </button>
 *         </li>
 *       ))}
 *     </ul>
 *   );
 * }
 * ```
 */
export function useSiriShortcuts(): UseSiriShortcutsState {
  const [isAvailable, setIsAvailable] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<ShortcutTemplate[]>([]);

  useEffect(() => {
    async function initialize() {
      try {
        // Dynamically import to avoid SSR issues
        const { getSiriShortcutsManager } = await import(
          '@/services/siri-shortcuts'
        );
        const manager = getSiriShortcutsManager();
        await manager.initialize();

        setIsAvailable(manager.isAvailable());

        // Fetch templates from API
        if (manager.isAvailable()) {
          const response = await fetch('/api/shortcuts');
          if (response.ok) {
            const data = await response.json();
            setTemplates(data.data ?? []);
          }
        }
      } catch {
        setIsAvailable(false);
      }

      setIsReady(true);
    }

    initialize();
  }, []);

  const donateShortcut = useCallback(
    async (
      type: ShortcutType,
      title: string,
      phrase: string,
      parameters?: Record<string, string>
    ): Promise<boolean> => {
      setIsLoading(true);
      setError(null);

      try {
        const { getSiriShortcutsManager } = await import(
          '@/services/siri-shortcuts'
        );
        const manager = getSiriShortcutsManager();
        const result = await manager.donateShortcut(type, title, phrase, parameters);

        if (!result.success) {
          setError(result.error ?? 'Failed to donate shortcut');
          return false;
        }

        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        setError(message);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const findItem = useCallback(
    async (itemName: string): Promise<FindItemResult | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch('/api/shortcuts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            intentType: 'find_item',
            parameters: { itemName },
          }),
        });

        if (!response.ok) {
          const data = await response.json();
          setError(data.error ?? 'Failed to find item');
          return null;
        }

        const data = await response.json();
        return data.data as FindItemResult;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        setError(message);
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const getStorageSummary = useCallback(async (): Promise<StorageSummaryResult | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/shortcuts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intentType: 'storage_summary',
          parameters: {},
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        setError(data.error ?? 'Failed to get storage summary');
        return null;
      }

      const data = await response.json();
      return data.data as StorageSummaryResult;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const getSuggestedShortcuts = useCallback(() => {
    return [
      {
        type: 'find_item' as ShortcutType,
        title: 'Find an item',
        suggestedPhrase: 'Where is my passport',
      },
      {
        type: 'storage_summary' as ShortcutType,
        title: "What's in my storage",
        suggestedPhrase: "What's in my storage",
      },
      {
        type: 'quick_capture' as ShortcutType,
        title: 'Add item to inventory',
        suggestedPhrase: 'Add to Possessions',
      },
      {
        type: 'recent_items' as ShortcutType,
        title: 'Recent items',
        suggestedPhrase: 'Show my recent items',
      },
    ];
  }, []);

  return {
    isAvailable,
    isReady,
    isLoading,
    error,
    templates,
    donateShortcut,
    findItem,
    getStorageSummary,
    getSuggestedShortcuts,
  };
}

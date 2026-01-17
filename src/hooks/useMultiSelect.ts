'use client';

import { useState, useCallback, useMemo } from 'react';

export interface UseMultiSelectOptions<T extends { id: string }> {
  /** All items available for selection */
  items: T[];
  /** Called when selection changes */
  onSelectionChange?: (selectedIds: Set<string>) => void;
}

export interface UseMultiSelectReturn {
  /** Whether multi-select mode is active */
  isSelectionMode: boolean;
  /** Set of selected item IDs */
  selectedIds: Set<string>;
  /** Number of selected items */
  selectedCount: number;
  /** Enter multi-select mode */
  enterSelectionMode: () => void;
  /** Exit multi-select mode and clear selections */
  exitSelectionMode: () => void;
  /** Toggle selection of a single item */
  toggleSelection: (itemId: string) => void;
  /** Select all items */
  selectAll: () => void;
  /** Deselect all items */
  deselectAll: () => void;
  /** Check if an item is selected */
  isSelected: (itemId: string) => boolean;
  /** Whether all items are selected */
  allSelected: boolean;
}

/**
 * Hook for managing multi-select state in item lists.
 * Provides selection mode toggle, individual item selection,
 * and select all functionality.
 *
 * @example
 * ```tsx
 * const {
 *   isSelectionMode,
 *   selectedIds,
 *   selectedCount,
 *   enterSelectionMode,
 *   exitSelectionMode,
 *   toggleSelection,
 *   selectAll,
 *   isSelected,
 * } = useMultiSelect({ items });
 * ```
 */
export function useMultiSelect<T extends { id: string }>({
  items,
  onSelectionChange,
}: UseMultiSelectOptions<T>): UseMultiSelectReturn {
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const updateSelection = useCallback(
    (newSelection: Set<string>) => {
      setSelectedIds(newSelection);
      onSelectionChange?.(newSelection);
    },
    [onSelectionChange]
  );

  const enterSelectionMode = useCallback(() => {
    setIsSelectionMode(true);
  }, []);

  const exitSelectionMode = useCallback(() => {
    setIsSelectionMode(false);
    updateSelection(new Set());
  }, [updateSelection]);

  const toggleSelection = useCallback(
    (itemId: string) => {
      setSelectedIds((prev) => {
        const newSelection = new Set(prev);
        if (newSelection.has(itemId)) {
          newSelection.delete(itemId);
        } else {
          newSelection.add(itemId);
        }
        onSelectionChange?.(newSelection);
        return newSelection;
      });
    },
    [onSelectionChange]
  );

  const selectAll = useCallback(() => {
    const allIds = new Set(items.map((item) => item.id));
    updateSelection(allIds);
  }, [items, updateSelection]);

  const deselectAll = useCallback(() => {
    updateSelection(new Set());
  }, [updateSelection]);

  const isSelected = useCallback(
    (itemId: string) => selectedIds.has(itemId),
    [selectedIds]
  );

  const allSelected = useMemo(
    () => items.length > 0 && selectedIds.size === items.length,
    [items.length, selectedIds.size]
  );

  const selectedCount = selectedIds.size;

  return {
    isSelectionMode,
    selectedIds,
    selectedCount,
    enterSelectionMode,
    exitSelectionMode,
    toggleSelection,
    selectAll,
    deselectAll,
    isSelected,
    allSelected,
  };
}

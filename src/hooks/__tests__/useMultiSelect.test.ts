/**
 * @jest-environment jsdom
 */
import { renderHook, act } from '@testing-library/react';
import { useMultiSelect } from '../useMultiSelect';

describe('useMultiSelect', () => {
  const mockItems = [
    { id: 'item-1' },
    { id: 'item-2' },
    { id: 'item-3' },
  ];

  describe('initialization', () => {
    it('should initialize with selection mode disabled', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      expect(result.current.isSelectionMode).toBe(false);
    });

    it('should initialize with no items selected', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      expect(result.current.selectedIds.size).toBe(0);
      expect(result.current.selectedCount).toBe(0);
    });

    it('should initialize with allSelected as false', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      expect(result.current.allSelected).toBe(false);
    });
  });

  describe('enterSelectionMode', () => {
    it('should enable selection mode', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.enterSelectionMode();
      });

      expect(result.current.isSelectionMode).toBe(true);
    });
  });

  describe('exitSelectionMode', () => {
    it('should disable selection mode and clear selections', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      // Enter selection mode and select some items
      act(() => {
        result.current.enterSelectionMode();
        result.current.toggleSelection('item-1');
        result.current.toggleSelection('item-2');
      });

      expect(result.current.selectedCount).toBe(2);

      // Exit selection mode
      act(() => {
        result.current.exitSelectionMode();
      });

      expect(result.current.isSelectionMode).toBe(false);
      expect(result.current.selectedIds.size).toBe(0);
      expect(result.current.selectedCount).toBe(0);
    });
  });

  describe('toggleSelection', () => {
    it('should add item to selection when not selected', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.toggleSelection('item-1');
      });

      expect(result.current.selectedIds.has('item-1')).toBe(true);
      expect(result.current.selectedCount).toBe(1);
    });

    it('should remove item from selection when already selected', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.toggleSelection('item-1');
      });

      expect(result.current.selectedIds.has('item-1')).toBe(true);

      act(() => {
        result.current.toggleSelection('item-1');
      });

      expect(result.current.selectedIds.has('item-1')).toBe(false);
      expect(result.current.selectedCount).toBe(0);
    });

    it('should support multiple selections', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.toggleSelection('item-1');
        result.current.toggleSelection('item-3');
      });

      expect(result.current.selectedIds.has('item-1')).toBe(true);
      expect(result.current.selectedIds.has('item-2')).toBe(false);
      expect(result.current.selectedIds.has('item-3')).toBe(true);
      expect(result.current.selectedCount).toBe(2);
    });
  });

  describe('selectAll', () => {
    it('should select all items', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.selectAll();
      });

      expect(result.current.selectedIds.size).toBe(3);
      expect(result.current.selectedCount).toBe(3);
      expect(result.current.allSelected).toBe(true);
    });

    it('should work even when some items are already selected', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.toggleSelection('item-1');
        result.current.selectAll();
      });

      expect(result.current.selectedIds.size).toBe(3);
      expect(result.current.allSelected).toBe(true);
    });
  });

  describe('deselectAll', () => {
    it('should deselect all items', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.selectAll();
      });

      expect(result.current.selectedCount).toBe(3);

      act(() => {
        result.current.deselectAll();
      });

      expect(result.current.selectedIds.size).toBe(0);
      expect(result.current.selectedCount).toBe(0);
      expect(result.current.allSelected).toBe(false);
    });
  });

  describe('isSelected', () => {
    it('should return true for selected items', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.toggleSelection('item-2');
      });

      expect(result.current.isSelected('item-2')).toBe(true);
    });

    it('should return false for non-selected items', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.toggleSelection('item-2');
      });

      expect(result.current.isSelected('item-1')).toBe(false);
      expect(result.current.isSelected('item-3')).toBe(false);
    });
  });

  describe('allSelected', () => {
    it('should return true when all items are selected', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.toggleSelection('item-1');
        result.current.toggleSelection('item-2');
        result.current.toggleSelection('item-3');
      });

      expect(result.current.allSelected).toBe(true);
    });

    it('should return false when not all items are selected', () => {
      const { result } = renderHook(() => useMultiSelect({ items: mockItems }));

      act(() => {
        result.current.toggleSelection('item-1');
        result.current.toggleSelection('item-2');
      });

      expect(result.current.allSelected).toBe(false);
    });

    it('should return false when no items are available', () => {
      const { result } = renderHook(() => useMultiSelect({ items: [] }));

      expect(result.current.allSelected).toBe(false);
    });
  });

  describe('onSelectionChange callback', () => {
    it('should call onSelectionChange when toggling selection', () => {
      const onSelectionChange = jest.fn();
      const { result } = renderHook(() =>
        useMultiSelect({ items: mockItems, onSelectionChange })
      );

      act(() => {
        result.current.toggleSelection('item-1');
      });

      expect(onSelectionChange).toHaveBeenCalledWith(expect.any(Set));
      expect(onSelectionChange.mock.calls[0][0].has('item-1')).toBe(true);
    });

    it('should call onSelectionChange when selecting all', () => {
      const onSelectionChange = jest.fn();
      const { result } = renderHook(() =>
        useMultiSelect({ items: mockItems, onSelectionChange })
      );

      act(() => {
        result.current.selectAll();
      });

      expect(onSelectionChange).toHaveBeenCalled();
      expect(onSelectionChange.mock.calls[0][0].size).toBe(3);
    });

    it('should call onSelectionChange when exiting selection mode', () => {
      const onSelectionChange = jest.fn();
      const { result } = renderHook(() =>
        useMultiSelect({ items: mockItems, onSelectionChange })
      );

      act(() => {
        result.current.toggleSelection('item-1');
      });

      onSelectionChange.mockClear();

      act(() => {
        result.current.exitSelectionMode();
      });

      expect(onSelectionChange).toHaveBeenCalledWith(expect.any(Set));
      expect(onSelectionChange.mock.calls[0][0].size).toBe(0);
    });
  });

  describe('items list updates', () => {
    it('should handle empty items list', () => {
      const { result } = renderHook(() => useMultiSelect({ items: [] }));

      expect(result.current.selectedCount).toBe(0);
      expect(result.current.allSelected).toBe(false);
    });

    it('should update allSelected when items list changes', () => {
      const { result, rerender } = renderHook(
        ({ items }) => useMultiSelect({ items }),
        { initialProps: { items: mockItems } }
      );

      // Select all items
      act(() => {
        result.current.selectAll();
      });

      expect(result.current.allSelected).toBe(true);

      // Add another item
      rerender({ items: [...mockItems, { id: 'item-4' }] });

      // Now allSelected should be false since item-4 is not selected
      expect(result.current.allSelected).toBe(false);
    });
  });
});

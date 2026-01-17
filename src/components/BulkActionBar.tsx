'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { LocationPicker, LocationPath } from '@/components/LocationPicker';
import { CategoryPicker } from '@/components/CategoryPicker';
import { Move, Tag, Trash2, X, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { logError } from '@/lib/error-logger';
import { toast } from 'sonner';

export interface BulkActionBarProps {
  /** Number of selected items */
  selectedCount: number;
  /** IDs of selected items */
  selectedIds: Set<string>;
  /** Called when cancel/exit button is clicked */
  onCancel: () => void;
  /** Called after a successful bulk action to refresh data */
  onActionComplete?: () => void;
  /** Additional CSS classes */
  className?: string;
}

type BulkAction = 'move' | 'categorize' | 'delete';

/**
 * BulkActionBar - Fixed bottom bar for bulk item operations.
 * Shows when multi-select mode is active.
 *
 * Actions:
 * - Move: Move selected items to a new location
 * - Categorize: Assign a category to selected items
 * - Delete: Delete selected items (with confirmation)
 *
 * Accessibility:
 * - Uses aria-live for dynamic count updates
 * - All buttons have 44px minimum touch targets
 * - ARIA labels on all interactive elements
 */
export function BulkActionBar({
  selectedCount,
  selectedIds,
  onCancel,
  onActionComplete,
  className,
}: BulkActionBarProps) {
  const [activeAction, setActiveAction] = useState<BulkAction | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Move action state
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<LocationPath | null>(null);

  // Categorize action state
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // Delete confirmation state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const handleMove = () => {
    setActiveAction('move');
    setLocationPickerOpen(true);
  };

  const handleCategorize = () => {
    setActiveAction('categorize');
    setCategoryPickerOpen(true);
  };

  const handleDelete = () => {
    setActiveAction('delete');
    setDeleteDialogOpen(true);
  };

  const executeMove = async (location: LocationPath) => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/items/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'moveToLocation',
          itemIds: Array.from(selectedIds),
          data: {
            locationType: 'location',
            locationId: location.location.id,
          },
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to move items');
      }

      toast.success(`Moved ${selectedCount} item${selectedCount !== 1 ? 's' : ''}`);
      onActionComplete?.();
      onCancel(); // Exit selection mode
    } catch (error) {
      logError(error instanceof Error ? error : new Error(String(error)), {
        componentName: 'BulkActionBar',
        userAction: 'moveItems',
        metadata: { itemCount: selectedCount },
      });
      toast.error('Failed to move items');
    } finally {
      setIsLoading(false);
      setActiveAction(null);
      setSelectedLocation(null);
    }
  };

  const executeCategorize = async (category: string) => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/items/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assignCategory',
          itemIds: Array.from(selectedIds),
          data: { category },
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to categorize items');
      }

      toast.success(`Categorized ${selectedCount} item${selectedCount !== 1 ? 's' : ''}`);
      onActionComplete?.();
      onCancel(); // Exit selection mode
    } catch (error) {
      logError(error instanceof Error ? error : new Error(String(error)), {
        componentName: 'BulkActionBar',
        userAction: 'categorizeItems',
        metadata: { itemCount: selectedCount, category },
      });
      toast.error('Failed to categorize items');
    } finally {
      setIsLoading(false);
      setActiveAction(null);
      setSelectedCategory(null);
    }
  };

  const executeDelete = async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/items/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          itemIds: Array.from(selectedIds),
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete items');
      }

      toast.success(`Deleted ${selectedCount} item${selectedCount !== 1 ? 's' : ''}`);
      onActionComplete?.();
      onCancel(); // Exit selection mode
    } catch (error) {
      logError(error instanceof Error ? error : new Error(String(error)), {
        componentName: 'BulkActionBar',
        userAction: 'deleteItems',
        metadata: { itemCount: selectedCount },
      });
      toast.error('Failed to delete items');
    } finally {
      setIsLoading(false);
      setActiveAction(null);
      setDeleteDialogOpen(false);
    }
  };

  const handleLocationSelected = (location: LocationPath) => {
    setSelectedLocation(location);
    setLocationPickerOpen(false);
    executeMove(location);
  };

  const handleCategorySelected = (category: string) => {
    setSelectedCategory(category);
    setCategoryPickerOpen(false);
    executeCategorize(category);
  };

  return (
    <>
      {/* Fixed bottom action bar */}
      <div
        className={cn(
          'fixed bottom-0 left-0 right-0 z-50',
          'bg-background border-t shadow-lg',
          'safe-area-bottom',
          className
        )}
        role="toolbar"
        aria-label="Bulk actions"
      >
        <div className="container max-w-4xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            {/* Selection count */}
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={onCancel}
                aria-label="Cancel selection"
                className="min-h-[44px] min-w-[44px]"
                disabled={isLoading}
              >
                <X className="h-5 w-5" />
              </Button>
              <span
                className="text-sm font-medium"
                aria-live="polite"
                aria-atomic="true"
              >
                {selectedCount} selected
              </span>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleMove}
                disabled={isLoading || selectedCount === 0}
                aria-label={`Move ${selectedCount} selected item${selectedCount !== 1 ? 's' : ''}`}
                className="min-h-[44px] gap-2"
              >
                {isLoading && activeAction === 'move' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Move className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Move</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleCategorize}
                disabled={isLoading || selectedCount === 0}
                aria-label={`Categorize ${selectedCount} selected item${selectedCount !== 1 ? 's' : ''}`}
                className="min-h-[44px] gap-2"
              >
                {isLoading && activeAction === 'categorize' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Tag className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Categorize</span>
              </Button>

              <Button
                variant="destructive"
                size="sm"
                onClick={handleDelete}
                disabled={isLoading || selectedCount === 0}
                aria-label={`Delete ${selectedCount} selected item${selectedCount !== 1 ? 's' : ''}`}
                className="min-h-[44px] gap-2"
              >
                {isLoading && activeAction === 'delete' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Delete</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Location Picker Dialog */}
      <LocationPicker
        value={selectedLocation}
        onChange={handleLocationSelected}
        open={locationPickerOpen}
        onOpenChange={(open) => {
          setLocationPickerOpen(open);
          if (!open) setActiveAction(null);
        }}
      />

      {/* Category Picker Dialog */}
      <CategoryPicker
        value={selectedCategory}
        onChange={handleCategorySelected}
        open={categoryPickerOpen}
        onOpenChange={(open) => {
          setCategoryPickerOpen(open);
          if (!open) setActiveAction(null);
        }}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          setDeleteDialogOpen(open);
          if (!open) setActiveAction(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {selectedCount} item{selectedCount !== 1 ? 's' : ''}?</DialogTitle>
            <DialogDescription>
              This action cannot be undone. The selected items will be permanently deleted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={isLoading}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={executeDelete}
              disabled={isLoading}
              className="min-h-[44px]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Deleting...
                </>
              ) : (
                'Delete'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

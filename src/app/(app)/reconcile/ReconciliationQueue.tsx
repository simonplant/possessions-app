'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  MapPin,
  SkipForward,
  CheckCircle,
  Layers,
  Package,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { LocationPicker, LocationPath } from '@/components/LocationPicker';
import { Button } from '@/components/ui/button';
import { logError } from '@/lib/error-logger';
import { cn } from '@/lib/utils';
import { useSwipeGesture } from '@/hooks/useSwipeGesture';

interface ReconciliationItem {
  id: string;
  name: string;
  category: string | null;
  images: string[] | null;
  state: string;
  value: string | null;
  createdAt: Date;
  currentBuildingId: string | null;
  currentLocationId: string | null;
}

interface ReconciliationQueueProps {
  items: ReconciliationItem[];
  totalCount: number;
}

type ViewMode = 'single' | 'bulk';

export function ReconciliationQueue({ items: initialItems, totalCount }: ReconciliationQueueProps) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [reconciledCount, setReconciledCount] = useState(0);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<LocationPath | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('single');
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);

  const currentItem = items[currentIndex];

  const goToNext = useCallback(() => {
    if (currentIndex < items.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      // All done
      setItems([]);
    }
  }, [currentIndex, items.length]);

  const handleAssignLocation = useCallback(
    async (location: LocationPath, itemIds?: string[]) => {
      if (isProcessing) return;

      setIsProcessing(true);

      try {
        const idsToAssign = itemIds ?? [currentItem?.id];
        if (!idsToAssign || idsToAssign.length === 0) return;

        const response = await fetch('/api/items/reconcile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemIds: idsToAssign,
            buildingId: location.property.id,
            locationId: location.location.id,
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error ?? 'Failed to assign location');
        }

        const assignedCount = idsToAssign.length;
        setReconciledCount((prev) => prev + assignedCount);

        if (viewMode === 'single') {
          goToNext();
        } else {
          // Remove assigned items from list
          setItems((prev) => prev.filter((item) => !idsToAssign.includes(item.id)));
          setSelectedItems(new Set());
        }

        toast.success(
          assignedCount === 1
            ? 'Location assigned successfully'
            : `Location assigned to ${assignedCount} items`
        );
      } catch (error) {
        logError(error, { componentName: 'ReconciliationQueue', userAction: 'assignLocation' });
        toast.error('Failed to assign location. Please try again.');
      } finally {
        setIsProcessing(false);
        setShowLocationPicker(false);
      }
    },
    [currentItem, isProcessing, viewMode, goToNext]
  );

  const handleLocationSelected = useCallback(
    (location: LocationPath) => {
      setSelectedLocation(location);
      if (viewMode === 'bulk' && selectedItems.size > 0) {
        handleAssignLocation(location, Array.from(selectedItems));
      } else {
        handleAssignLocation(location);
      }
    },
    [handleAssignLocation, viewMode, selectedItems]
  );

  const handleSkip = useCallback(async () => {
    if (!currentItem || isProcessing) return;

    setIsProcessing(true);

    try {
      const response = await fetch('/api/items/reconcile/skip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: currentItem.id }),
      });

      if (!response.ok) {
        throw new Error('Failed to skip item');
      }

      goToNext();
    } catch (error) {
      logError(error, { componentName: 'ReconciliationQueue', userAction: 'skipItem' });
      toast.error('Failed to skip item. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  }, [currentItem, isProcessing, goToNext]);

  const toggleItemSelection = (itemId: string) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const selectAll = () => {
    setSelectedItems(new Set(items.map((item) => item.id)));
  };

  const deselectAll = () => {
    setSelectedItems(new Set());
  };

  const handleBulkAssign = () => {
    if (selectedItems.size === 0) {
      toast.error('Please select at least one item');
      return;
    }
    setShowLocationPicker(true);
  };

  // Swipe gesture handlers for single item mode
  const handleSwipeSwiping = useCallback((deltaX: number) => {
    // Only track horizontal movement for visual feedback
    setSwipeOffset(deltaX);
    if (deltaX > 30) {
      setSwipeDirection('right');
    } else if (deltaX < -30) {
      setSwipeDirection('left');
    } else {
      setSwipeDirection(null);
    }
  }, []);

  const handleSwipeRight = useCallback(() => {
    if (isProcessing) return;
    // Swipe right opens location picker to assign
    setShowLocationPicker(true);
    setSwipeOffset(0);
    setSwipeDirection(null);
  }, [isProcessing]);

  const handleSwipeLeft = useCallback(() => {
    if (isProcessing) return;
    // Swipe left skips the item
    handleSkip();
    setSwipeOffset(0);
    setSwipeDirection(null);
  }, [isProcessing, handleSkip]);

  const handleSwipeEnd = useCallback(() => {
    // Reset visual state if swipe wasn't completed
    setSwipeOffset(0);
    setSwipeDirection(null);
  }, []);

  const swipeHandlers = useSwipeGesture(
    {
      onSwipeRight: handleSwipeRight,
      onSwipeLeft: handleSwipeLeft,
      onSwiping: handleSwipeSwiping,
      onSwipeEnd: handleSwipeEnd,
    },
    { threshold: 80 }
  );

  // Session complete state
  if (items.length === 0) {
    return (
      <div className="bg-card border rounded-lg p-12 text-center">
        <span className="text-6xl mb-4 block">🎉</span>
        <h3 className="text-lg font-medium mb-2">Session Complete!</h3>
        <p className="text-muted-foreground mb-4">
          You reconciled {reconciledCount} item{reconciledCount !== 1 ? 's' : ''} in this session.
        </p>
        <Button
          onClick={() => router.refresh()}
          className="min-h-[44px]"
        >
          Check for More Items
        </Button>
      </div>
    );
  }

  const progressPercentage = ((currentIndex + reconciledCount) / totalCount) * 100;

  return (
    <div className="space-y-4">
      {/* Mode Toggle and Progress */}
      <div className="bg-card border rounded-lg p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex gap-2">
            <Button
              variant={viewMode === 'single' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('single')}
              className="min-h-[44px]"
              aria-pressed={viewMode === 'single'}
            >
              <Package className="h-4 w-4 mr-2" aria-hidden="true" />
              Single Item
            </Button>
            <Button
              variant={viewMode === 'bulk' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('bulk')}
              className="min-h-[44px]"
              aria-pressed={viewMode === 'bulk'}
            >
              <Layers className="h-4 w-4 mr-2" aria-hidden="true" />
              Bulk Select
            </Button>
          </div>
          <span className="text-sm text-muted-foreground">
            {reconciledCount} reconciled this session
          </span>
        </div>

        {/* Progress */}
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-muted-foreground">
              {viewMode === 'single'
                ? `Item ${currentIndex + 1} of ${items.length}`
                : `${selectedItems.size} selected`}
            </span>
            <span className="text-sm text-muted-foreground">
              {items.length} remaining
            </span>
          </div>
          <div className="w-full bg-muted rounded-full h-2">
            <div
              className="bg-primary h-2 rounded-full transition-all"
              style={{ width: `${Math.min(progressPercentage, 100)}%` }}
              role="progressbar"
              aria-valuenow={reconciledCount}
              aria-valuemin={0}
              aria-valuemax={totalCount}
              aria-label={`Progress: ${reconciledCount} of ${totalCount} items reconciled`}
            />
          </div>
        </div>
      </div>

      {/* Single Item View with Swipe Gestures */}
      {viewMode === 'single' && currentItem && (
        <div className="relative">
          {/* Swipe hint indicators */}
          <div className="absolute inset-y-0 left-0 w-16 flex items-center justify-center pointer-events-none z-10">
            <div
              className={cn(
                'flex items-center justify-center w-12 h-12 rounded-full transition-all duration-200',
                swipeDirection === 'left'
                  ? 'bg-orange-500 text-white scale-110'
                  : 'bg-muted/50 text-muted-foreground opacity-50'
              )}
              aria-hidden="true"
            >
              <ChevronLeft className="h-6 w-6" />
            </div>
          </div>
          <div className="absolute inset-y-0 right-0 w-16 flex items-center justify-center pointer-events-none z-10">
            <div
              className={cn(
                'flex items-center justify-center w-12 h-12 rounded-full transition-all duration-200',
                swipeDirection === 'right'
                  ? 'bg-primary text-primary-foreground scale-110'
                  : 'bg-muted/50 text-muted-foreground opacity-50'
              )}
              aria-hidden="true"
            >
              <ChevronRight className="h-6 w-6" />
            </div>
          </div>

          {/* Card with swipe handling */}
          <div
            className={cn(
              'bg-card border rounded-lg overflow-hidden transition-transform touch-pan-y',
              swipeDirection === 'right' && 'border-primary',
              swipeDirection === 'left' && 'border-orange-500'
            )}
            style={{
              transform: `translateX(${Math.max(-100, Math.min(100, swipeOffset * 0.5))}px)`,
            }}
            {...swipeHandlers}
            role="article"
            aria-label={`Item card for ${currentItem.name}. Swipe right to assign location, swipe left to skip.`}
          >
            {/* Image */}
            <div className="h-48 bg-muted flex items-center justify-center">
              {currentItem.images && currentItem.images.length > 0 ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentItem.images[0]}
                  alt={currentItem.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-6xl">📦</span>
              )}
            </div>

            {/* Details */}
            <div className="p-6">
              <div className="mb-4">
                <h2 className="text-xl font-bold">{currentItem.name}</h2>
                {currentItem.category && (
                  <p className="text-sm text-muted-foreground">{currentItem.category}</p>
                )}
              </div>

              {/* Current status */}
              <div className="mb-4 p-3 bg-orange-50 dark:bg-orange-950/20 rounded-lg border border-orange-200 dark:border-orange-800">
                <div className="flex items-center text-orange-700 dark:text-orange-400">
                  <MapPin className="w-4 h-4 mr-2" aria-hidden="true" />
                  <span className="font-medium">Location Unknown</span>
                </div>
                <p className="mt-1 text-sm text-orange-600 dark:text-orange-300">
                  {currentItem.state === 'UNKNOWN'
                    ? 'This item was marked as location unknown'
                    : 'No location has been set for this item'}
                </p>
              </div>

              {/* Value if present */}
              {currentItem.value && (
                <div className="mb-4 text-sm text-muted-foreground">
                  Value: ${currentItem.value}
                </div>
              )}

              {/* Question */}
              <p className="text-center font-medium mb-4">
                Where is this item located?
              </p>

              {/* Swipe hint */}
              <p className="text-center text-xs text-muted-foreground mb-4">
                <span className="inline-flex items-center gap-1">
                  <ChevronLeft className="h-3 w-3" aria-hidden="true" />
                  Swipe left to skip
                </span>
                <span className="mx-2">|</span>
                <span className="inline-flex items-center gap-1">
                  Swipe right to assign
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </span>
              </p>

              {/* Actions */}
              <div className="space-y-3">
                <Button
                  onClick={() => setShowLocationPicker(true)}
                  disabled={isProcessing}
                  className="w-full min-h-[44px]"
                  aria-label="Assign location to this item"
                >
                  <MapPin className="w-5 h-5 mr-2" aria-hidden="true" />
                  Assign Location
                </Button>
                <Button
                  variant="outline"
                  onClick={handleSkip}
                  disabled={isProcessing}
                  className="w-full min-h-[44px]"
                  aria-label="Skip this item for now"
                >
                  <SkipForward className="w-4 h-4 mr-2" aria-hidden="true" />
                  Skip for Now
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk View */}
      {viewMode === 'bulk' && (
        <div className="space-y-4">
          {/* Bulk Actions */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={selectAll}
              className="min-h-[44px]"
              aria-label="Select all items"
            >
              Select All
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={deselectAll}
              disabled={selectedItems.size === 0}
              className="min-h-[44px]"
              aria-label="Deselect all items"
            >
              Deselect All
            </Button>
            <div className="flex-1" />
            <Button
              onClick={handleBulkAssign}
              disabled={selectedItems.size === 0 || isProcessing}
              className="min-h-[44px]"
              aria-label={`Assign location to ${selectedItems.size} selected items`}
            >
              <CheckCircle className="w-4 h-4 mr-2" aria-hidden="true" />
              Assign Location ({selectedItems.size})
            </Button>
          </div>

          {/* Item Grid */}
          <div
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4"
            role="listbox"
            aria-label="Items to reconcile"
            aria-multiselectable="true"
          >
            {items.map((item) => {
              const isSelected = selectedItems.has(item.id);
              return (
                <div
                  key={item.id}
                  className={cn(
                    'bg-card border rounded-lg overflow-hidden cursor-pointer transition-all',
                    'hover:border-primary/50',
                    isSelected && 'ring-2 ring-primary border-primary'
                  )}
                  onClick={() => toggleItemSelection(item.id)}
                  role="option"
                  aria-selected={isSelected}
                >
                  {/* Selection indicator overlay */}
                  <div className="relative">
                    <div className="absolute top-2 left-2 z-10">
                      <div
                        className={cn(
                          'h-6 w-6 rounded border-2 flex items-center justify-center transition-colors',
                          isSelected
                            ? 'bg-primary border-primary text-primary-foreground'
                            : 'bg-background/80 border-muted-foreground/30'
                        )}
                      >
                        {isSelected && <Check className="h-4 w-4" aria-hidden="true" />}
                      </div>
                    </div>

                    {/* Image */}
                    <div className="h-32 bg-muted flex items-center justify-center">
                      {item.images && item.images.length > 0 ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.images[0]}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-4xl">📦</span>
                      )}
                    </div>
                  </div>

                  {/* Item Info */}
                  <div className="p-3">
                    <h3 className="font-medium text-sm truncate">{item.name}</h3>
                    {item.category && (
                      <p className="text-xs text-muted-foreground truncate">{item.category}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Location Picker Dialog */}
      <LocationPicker
        value={selectedLocation}
        onChange={handleLocationSelected}
        open={showLocationPicker}
        onOpenChange={setShowLocationPicker}
      />
    </div>
  );
}

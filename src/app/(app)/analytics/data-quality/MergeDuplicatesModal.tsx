'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, X, AlertTriangle, Loader2, Package, Calendar, Eye } from 'lucide-react';
import type { DuplicatePair, DuplicateItemInfo } from '@/services/duplicate-detection';
import type { MergeFieldSelection } from '@/services/duplicate-merge';
import { cn } from '@/lib/utils';

interface MergedPreview {
  name: string;
  category: string | null;
  value: string | null;
  location: string;
  imageCount: number;
}

interface MergeDuplicatesModalProps {
  pair: DuplicatePair | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMerge: (result: { survivingItemId: string; deletedItemId: string }) => void;
  onDismiss: (item1Id: string, item2Id: string) => void;
}

type FieldKey = keyof MergeFieldSelection;

interface FieldComparisonProps {
  label: string;
  field: FieldKey;
  item1Value: string | null;
  item2Value: string | null;
  selection: 'item1' | 'item2' | 'both';
  onSelect: (field: FieldKey, value: 'item1' | 'item2' | 'both') => void;
  allowBoth?: boolean;
}

function FieldComparison({
  label,
  field,
  item1Value,
  item2Value,
  selection,
  onSelect,
  allowBoth = false,
}: FieldComparisonProps) {
  const isDifferent = item1Value !== item2Value;

  return (
    <div className="border rounded-lg p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        {isDifferent && (
          <Badge variant="outline" className="text-xs bg-yellow-50 text-yellow-700 border-yellow-200">
            Different
          </Badge>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onSelect(field, 'item1')}
          className={cn(
            'p-2 rounded-md border text-left text-sm min-h-[44px] transition-colors',
            'hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
            selection === 'item1' && 'border-primary bg-primary/10',
            !item1Value && 'text-muted-foreground italic'
          )}
          aria-label={`Select ${label} from item 1`}
          aria-pressed={selection === 'item1'}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">{item1Value || 'Not set'}</span>
            {selection === 'item1' && <Check className="h-4 w-4 text-primary shrink-0" />}
          </div>
        </button>
        <button
          type="button"
          onClick={() => onSelect(field, 'item2')}
          className={cn(
            'p-2 rounded-md border text-left text-sm min-h-[44px] transition-colors',
            'hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
            selection === 'item2' && 'border-primary bg-primary/10',
            !item2Value && 'text-muted-foreground italic'
          )}
          aria-label={`Select ${label} from item 2`}
          aria-pressed={selection === 'item2'}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">{item2Value || 'Not set'}</span>
            {selection === 'item2' && <Check className="h-4 w-4 text-primary shrink-0" />}
          </div>
        </button>
      </div>
      {allowBoth && (
        <button
          type="button"
          onClick={() => onSelect(field, 'both')}
          className={cn(
            'w-full p-2 rounded-md border text-center text-sm min-h-[44px] transition-colors',
            'hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
            selection === 'both' && 'border-primary bg-primary/10'
          )}
          aria-label={`Keep both values for ${label}`}
          aria-pressed={selection === 'both'}
        >
          <div className="flex items-center justify-center gap-2">
            <span>Keep both</span>
            {selection === 'both' && <Check className="h-4 w-4 text-primary" />}
          </div>
        </button>
      )}
    </div>
  );
}

function ItemCard({ item, label }: { item: DuplicateItemInfo; label: string }) {
  return (
    <div className="border rounded-lg p-3 space-y-2">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="flex gap-3">
        <div className="w-16 h-16 rounded-lg bg-muted flex items-center justify-center overflow-hidden shrink-0">
          {item.images && item.images.length > 0 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.images[0]}
              alt={item.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <Package className="h-6 w-6 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-medium truncate">{item.name}</div>
          {item.category && (
            <div className="text-sm text-muted-foreground truncate">{item.category}</div>
          )}
          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
            <Calendar className="h-3 w-3" />
            <span>Added {new Date(item.createdAt).toLocaleDateString()}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function MergedPreviewCard({ preview }: { preview: MergedPreview }) {
  return (
    <div
      className="border-2 border-primary rounded-lg p-4 bg-primary/5"
      role="region"
      aria-label="Merged item preview"
    >
      <div className="flex items-center gap-2 mb-3">
        <Eye className="h-4 w-4 text-primary" aria-hidden="true" />
        <span className="text-sm font-medium text-primary">Merged Result Preview</span>
      </div>
      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Name:</span>
          <span className="font-medium">{preview.name}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Category:</span>
          <span className="font-medium">{preview.category || 'Not set'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Value:</span>
          <span className="font-medium">{preview.value || 'Not set'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Location:</span>
          <span className="font-medium">{preview.location}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Photos:</span>
          <span className="font-medium">{preview.imageCount} photo(s)</span>
        </div>
      </div>
    </div>
  );
}

export function MergeDuplicatesModal({
  pair,
  open,
  onOpenChange,
  onMerge,
  onDismiss,
}: MergeDuplicatesModalProps) {
  const [fieldSelections, setFieldSelections] = useState<MergeFieldSelection>({
    name: 'item1',
    description: 'item1',
    category: 'item1',
    value: 'item1',
    images: 'both',
    location: 'item1',
    notes: 'both',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectionAnnouncement, setSelectionAnnouncement] = useState<string>('');

  // Reset selections when pair changes
  useEffect(() => {
    if (pair) {
      setFieldSelections({
        name: 'item1',
        description: 'item1',
        category: 'item1',
        value: 'item1',
        images: 'both',
        location: 'item1',
        notes: 'both',
      });
      setError(null);
      setSelectionAnnouncement('');
    }
  }, [pair]);

  const handleFieldSelect = useCallback(
    (field: FieldKey, value: 'item1' | 'item2' | 'both') => {
      setFieldSelections((prev) => ({ ...prev, [field]: value }));
      // Announce the change for screen readers
      const displayValue = value === 'both' ? 'both items' : value === 'item1' ? 'Item 1' : 'Item 2';
      setSelectionAnnouncement(`${field} will use value from ${displayValue}`);
    },
    []
  );

  // Compute the merged preview based on current selections
  const computeMergedPreview = useCallback((): MergedPreview | null => {
    if (!pair) return null;
    const { item1, item2 } = pair;

    // Helper to get value based on selection
    const getValue = <T,>(field: keyof MergeFieldSelection, v1: T, v2: T): T => {
      return fieldSelections[field] === 'item2' ? v2 : v1;
    };

    // Compute image count
    let imageCount = 0;
    if (fieldSelections.images === 'both') {
      const images1 = item1.images?.length || 0;
      const images2 = item2.images?.length || 0;
      imageCount = images1 + images2;
    } else if (fieldSelections.images === 'item1') {
      imageCount = item1.images?.length || 0;
    } else {
      imageCount = item2.images?.length || 0;
    }

    // Helper to format location
    const formatLocationForPreview = (item: DuplicateItemInfo) => {
      if (item.currentLocationId) {
        return item.currentLocationId.substring(0, 8) + '...';
      }
      if (item.currentBuildingId) {
        return item.currentBuildingId.substring(0, 8) + '...';
      }
      return 'Unknown';
    };

    return {
      name: getValue('name', item1.name, item2.name),
      category: getValue('category', item1.category, item2.category),
      value: getValue('value', item1.value ? `$${item1.value}` : null, item2.value ? `$${item2.value}` : null),
      location: fieldSelections.location === 'item2' ? formatLocationForPreview(item2) : formatLocationForPreview(item1),
      imageCount,
    };
  }, [pair, fieldSelections]);

  const mergedPreview = computeMergedPreview();

  const handleMerge = async () => {
    if (!pair) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/data-quality/duplicates/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item1Id: pair.item1.id,
          item2Id: pair.item2.id,
          fieldSelections,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to merge items');
      }

      const { data } = await response.json();
      onMerge(data);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to merge items');
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = async () => {
    if (!pair) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/data-quality/duplicates/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item1Id: pair.item1.id,
          item2Id: pair.item2.id,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to dismiss pair');
      }

      onDismiss(pair.item1.id, pair.item2.id);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dismiss pair');
    } finally {
      setLoading(false);
    }
  };

  if (!pair) return null;

  const { item1, item2 } = pair;

  // Helper to format location
  const formatLocation = (item: DuplicateItemInfo) => {
    if (item.currentLocationId) {
      return item.currentLocationId.substring(0, 8) + '...';
    }
    if (item.currentBuildingId) {
      return item.currentBuildingId.substring(0, 8) + '...';
    }
    return 'Unknown';
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Review Duplicate Items</DialogTitle>
          <DialogDescription>
            Compare these items side-by-side and choose which values to keep in the merged item.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 -mx-6 px-6" role="region" aria-label="Duplicate items comparison">
          {/* Confidence Badge */}
          <div className="flex items-center justify-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                'text-sm',
                pair.confidence >= 90
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : pair.confidence >= 80
                    ? 'bg-orange-50 text-orange-700 border-orange-200'
                    : 'bg-yellow-50 text-yellow-700 border-yellow-200'
              )}
            >
              {pair.confidence}% match confidence
            </Badge>
          </div>

          {/* Item Preview Cards */}
          <div className="grid grid-cols-2 gap-3">
            <ItemCard item={item1} label="Item 1 (will survive)" />
            <ItemCard item={item2} label="Item 2 (will be merged)" />
          </div>

          {/* Match Reasons */}
          <div className="bg-muted/50 rounded-lg p-3">
            <div className="text-xs font-medium text-muted-foreground mb-2">Why these match:</div>
            <ul className="text-sm space-y-1">
              {pair.reasons.map((reason, idx) => (
                <li key={idx} className="text-muted-foreground">
                  • {reason.description}
                </li>
              ))}
            </ul>
          </div>

          {/* Field Comparisons */}
          <div className="space-y-3">
            <div className="text-sm font-medium">Select which values to keep:</div>

            <FieldComparison
              label="Name"
              field="name"
              item1Value={item1.name}
              item2Value={item2.name}
              selection={fieldSelections.name}
              onSelect={handleFieldSelect}
            />

            <FieldComparison
              label="Category"
              field="category"
              item1Value={item1.category}
              item2Value={item2.category}
              selection={fieldSelections.category}
              onSelect={handleFieldSelect}
            />

            <FieldComparison
              label="Value"
              field="value"
              item1Value={item1.value ? `$${item1.value}` : null}
              item2Value={item2.value ? `$${item2.value}` : null}
              selection={fieldSelections.value}
              onSelect={handleFieldSelect}
            />

            <FieldComparison
              label="Location"
              field="location"
              item1Value={formatLocation(item1)}
              item2Value={formatLocation(item2)}
              selection={fieldSelections.location}
              onSelect={handleFieldSelect}
            />

            <FieldComparison
              label="Images"
              field="images"
              item1Value={item1.images?.length ? `${item1.images.length} photo(s)` : null}
              item2Value={item2.images?.length ? `${item2.images.length} photo(s)` : null}
              selection={fieldSelections.images}
              onSelect={handleFieldSelect}
              allowBoth
            />
          </div>

          {/* Screen reader announcement for selection changes */}
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {selectionAnnouncement}
          </div>

          {/* Merged Preview */}
          {mergedPreview && <MergedPreviewCard preview={mergedPreview} />}

          {/* Info Box */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex gap-2">
            <AlertTriangle className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-sm text-blue-700">
              <strong>History will be preserved:</strong> All events from both items will be
              combined into the merged item&apos;s history.
            </div>
          </div>

          {/* Error Display */}
          {error && (
            <div
              className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700"
              role="alert"
              aria-live="polite"
            >
              {error}
            </div>
          )}
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2 border-t pt-4 -mx-6 px-6">
          <Button
            variant="outline"
            onClick={handleDismiss}
            disabled={loading}
            className="w-full sm:w-auto min-h-[44px]"
            aria-label="Not duplicates - dismiss this pair"
          >
            <X className="h-4 w-4 mr-2" />
            Not Duplicates
          </Button>
          <div className="flex-1" />
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
            className="w-full sm:w-auto min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            onClick={handleMerge}
            disabled={loading}
            className="w-full sm:w-auto min-h-[44px]"
            aria-label="Merge these items"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Merging...
              </>
            ) : (
              <>
                <Check className="h-4 w-4 mr-2" />
                Merge Items
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

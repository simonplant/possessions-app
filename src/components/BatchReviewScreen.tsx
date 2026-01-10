'use client';

import * as React from 'react';
import { useState, useCallback, useMemo } from 'react';
import {
  Check,
  Edit2,
  MapPin,
  Package,
  X,
  Trash2,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

/**
 * Batch item with photo data and AI suggestions
 */
export interface BatchReviewItem {
  id: string;
  photoData: string; // base64 image data
  thumbnail?: string;
  name: string;
  category?: string;
  estimatedValue?: number;
  confidence?: number;
  aiProcessing?: 'pending' | 'processing' | 'complete' | 'error';
}

/**
 * Location assignment for items
 */
export interface BatchReviewLocation {
  propertyId?: string;
  propertyName?: string;
  locationId?: string;
  locationName?: string;
}

/**
 * Property with locations for picker
 */
export interface BatchReviewProperty {
  id: string;
  name: string;
  locations?: Array<{ id: string; name: string }>;
}

export interface BatchReviewScreenProps {
  /** Items to review from batch capture */
  items: BatchReviewItem[];
  /** Initial location for all items */
  initialLocation?: BatchReviewLocation;
  /** Available properties for location picker */
  properties?: BatchReviewProperty[];
  /** Called when items are saved */
  onSave: (items: BatchReviewItem[], location: BatchReviewLocation) => void;
  /** Called when user cancels */
  onCancel: () => void;
  /** Whether save is in progress */
  isSaving?: boolean;
}

/**
 * BatchReviewScreen - Review and edit batch captured items
 *
 * B2-002: Batch review screen - Review and edit batch captures
 *
 * Features:
 * - Grid view with thumbnails
 * - AI-suggested names with edit option
 * - Bulk location assignment
 * - Individual inline editing
 * - Accept All action
 * - Responsive design (320px-1920px)
 * - Accessible with ARIA labels
 */
export function BatchReviewScreen({
  items: initialItems,
  initialLocation,
  properties = [],
  onSave,
  onCancel,
  isSaving = false,
}: BatchReviewScreenProps) {
  // State
  const [items, setItems] = useState<BatchReviewItem[]>(initialItems);
  const [location, setLocation] = useState<BatchReviewLocation>(initialLocation || {});
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<BatchReviewItem> | null>(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);

  // Find selected property for nested location selection
  const selectedProperty = useMemo(
    () => properties.find((p) => p.id === location.propertyId),
    [properties, location.propertyId]
  );

  // Count processing items
  const processingCount = useMemo(
    () => items.filter((i) => i.aiProcessing === 'pending' || i.aiProcessing === 'processing').length,
    [items]
  );

  // Handle property change
  const handlePropertyChange = useCallback(
    (propertyId: string) => {
      const property = properties.find((p) => p.id === propertyId);
      setLocation({
        propertyId,
        propertyName: property?.name,
        locationId: undefined,
        locationName: undefined,
      });
    },
    [properties]
  );

  // Handle location change
  const handleLocationChange = useCallback(
    (locationId: string) => {
      const loc = selectedProperty?.locations?.find((l) => l.id === locationId);
      setLocation((prev) => ({
        ...prev,
        locationId,
        locationName: loc?.name,
      }));
    },
    [selectedProperty]
  );

  // Start editing an item
  const handleStartEdit = useCallback((item: BatchReviewItem) => {
    setEditingItemId(item.id);
    setEditForm({
      name: item.name,
      category: item.category,
      estimatedValue: item.estimatedValue,
    });
  }, []);

  // Save edit
  const handleSaveEdit = useCallback(() => {
    if (!editingItemId || !editForm) return;

    setItems((prev) =>
      prev.map((item) =>
        item.id === editingItemId
          ? {
              ...item,
              name: editForm.name || item.name,
              category: editForm.category,
              estimatedValue: editForm.estimatedValue,
            }
          : item
      )
    );

    setEditingItemId(null);
    setEditForm(null);
  }, [editingItemId, editForm]);

  // Cancel edit
  const handleCancelEdit = useCallback(() => {
    setEditingItemId(null);
    setEditForm(null);
  }, []);

  // Delete item
  const handleDeleteItem = useCallback((itemId: string) => {
    setItems((prev) => prev.filter((i) => i.id !== itemId));
  }, []);

  // Accept all items as-is
  const handleAcceptAll = useCallback(() => {
    onSave(items, location);
  }, [items, location, onSave]);

  // Build location display string
  const locationDisplayString = useMemo(() => {
    if (location.propertyName && location.locationName) {
      return `${location.propertyName} → ${location.locationName}`;
    }
    if (location.propertyName) {
      return location.propertyName;
    }
    return null;
  }, [location]);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-background border-b border-border px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={onCancel}
              disabled={isSaving}
              className="min-h-[44px] min-w-[44px]"
              aria-label="Cancel and go back"
            >
              <X className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-lg font-semibold">Review Items</h1>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {items.length} item{items.length !== 1 ? 's' : ''} to review
                {processingCount > 0 && ` (${processingCount} processing)`}
              </p>
            </div>
          </div>

          <Button
            onClick={handleAcceptAll}
            disabled={items.length === 0 || isSaving}
            className="min-h-[44px] gap-2"
            aria-label={`Accept all ${items.length} items and save`}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>Accept All</span>
              </>
            )}
          </Button>
        </div>
      </header>

      {/* Bulk Location Assignment */}
      <div className="border-b border-border px-4 py-3 bg-muted/30">
        <div className="max-w-6xl mx-auto">
          <Button
            variant="outline"
            onClick={() => setShowLocationPicker(true)}
            className="w-full sm:w-auto min-h-[44px] gap-2 justify-start"
            aria-label="Set location for all items"
          >
            <MapPin className="h-4 w-4 text-primary" />
            <span className="truncate">
              {locationDisplayString || 'Set location for all items...'}
            </span>
          </Button>
        </div>
      </div>

      {/* Items Grid */}
      <main className="px-4 py-6">
        <div className="max-w-6xl mx-auto">
          {items.length === 0 ? (
            <div
              className="text-center py-12 px-4 rounded-lg border border-dashed border-border"
              role="status"
            >
              <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No items to review.</p>
              <Button variant="outline" onClick={onCancel} className="mt-4 min-h-[44px]">
                Go Back
              </Button>
            </div>
          ) : (
            <div
              className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
              role="list"
              aria-label="Items to review"
            >
              {items.map((item, index) => (
                <BatchReviewCard
                  key={item.id}
                  item={item}
                  index={index}
                  isEditing={editingItemId === item.id}
                  editForm={editingItemId === item.id ? editForm : null}
                  onStartEdit={() => handleStartEdit(item)}
                  onSaveEdit={handleSaveEdit}
                  onCancelEdit={handleCancelEdit}
                  onEditFormChange={setEditForm}
                  onDelete={() => handleDeleteItem(item.id)}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Location Picker Modal */}
      <Dialog open={showLocationPicker} onOpenChange={setShowLocationPicker}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set Location for All Items</DialogTitle>
            <DialogDescription>
              This location will apply to all {items.length} item{items.length !== 1 ? 's' : ''}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Property Select */}
            <div className="space-y-2">
              <label htmlFor="bulk-property" className="text-sm font-medium">
                Property
              </label>
              <Select
                value={location.propertyId || ''}
                onValueChange={handlePropertyChange}
              >
                <SelectTrigger id="bulk-property" className="min-h-[44px]">
                  <SelectValue placeholder="Select property..." />
                </SelectTrigger>
                <SelectContent>
                  {properties.map((property) => (
                    <SelectItem key={property.id} value={property.id}>
                      {property.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Location Select (when property has locations) */}
            {selectedProperty?.locations && selectedProperty.locations.length > 0 && (
              <div className="space-y-2">
                <label htmlFor="bulk-location" className="text-sm font-medium">
                  Room / Area
                </label>
                <Select
                  value={location.locationId || ''}
                  onValueChange={handleLocationChange}
                >
                  <SelectTrigger id="bulk-location" className="min-h-[44px]">
                    <SelectValue placeholder="Select location..." />
                  </SelectTrigger>
                  <SelectContent>
                    {selectedProperty.locations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setLocation({});
                setShowLocationPicker(false);
              }}
              className="flex-1 min-h-[44px]"
            >
              Clear
            </Button>
            <Button
              onClick={() => setShowLocationPicker(false)}
              className="flex-1 min-h-[44px]"
            >
              Done
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * Individual item card in the review grid
 */
interface BatchReviewCardProps {
  item: BatchReviewItem;
  index: number;
  isEditing: boolean;
  editForm: Partial<BatchReviewItem> | null;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onEditFormChange: (form: Partial<BatchReviewItem> | null) => void;
  onDelete: () => void;
}

const BatchReviewCard = React.memo(function BatchReviewCard({
  item,
  index,
  isEditing,
  editForm,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onEditFormChange,
  onDelete,
}: BatchReviewCardProps) {
  const handleNameChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onEditFormChange({ ...editForm, name: e.target.value });
    },
    [editForm, onEditFormChange]
  );

  const handleCategoryChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onEditFormChange({ ...editForm, category: e.target.value });
    },
    [editForm, onEditFormChange]
  );

  const handleValueChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value ? parseFloat(e.target.value) : undefined;
      onEditFormChange({ ...editForm, estimatedValue: value });
    },
    [editForm, onEditFormChange]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        onSaveEdit();
      } else if (e.key === 'Escape') {
        onCancelEdit();
      }
    },
    [onSaveEdit, onCancelEdit]
  );

  // Determine thumbnail source
  const imageSrc = item.thumbnail
    ? `data:image/jpeg;base64,${item.thumbnail}`
    : `data:image/jpeg;base64,${item.photoData}`;

  return (
    <div
      className={cn(
        'relative flex flex-col rounded-lg border bg-card overflow-hidden transition-shadow',
        isEditing ? 'ring-2 ring-primary shadow-lg' : 'hover:shadow-md'
      )}
      role="listitem"
      aria-label={`Item ${index + 1}: ${item.name}`}
    >
      {/* Thumbnail */}
      <div className="relative aspect-square bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageSrc}
          alt={`Photo of ${item.name}`}
          className="w-full h-full object-cover"
          loading="lazy"
        />

        {/* Processing overlay */}
        {(item.aiProcessing === 'pending' || item.aiProcessing === 'processing') && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <Loader2 className="h-6 w-6 text-white animate-spin" />
          </div>
        )}

        {/* Low confidence badge */}
        {item.confidence !== undefined && item.confidence < 0.7 && (
          <Badge
            variant="secondary"
            className="absolute top-2 left-2 text-xs bg-yellow-100 text-yellow-800"
          >
            Low confidence
          </Badge>
        )}

        {/* Delete button */}
        <button
          type="button"
          onClick={onDelete}
          className={cn(
            'absolute top-2 right-2 p-1.5 rounded-full bg-black/50 text-white',
            'hover:bg-destructive transition-colors',
            'min-h-[32px] min-w-[32px] flex items-center justify-center'
          )}
          aria-label={`Remove ${item.name}`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Content */}
      <div className="p-3 flex-1 flex flex-col">
        {isEditing && editForm ? (
          // Edit mode
          <div className="space-y-2" onKeyDown={handleKeyDown}>
            <Input
              type="text"
              value={editForm.name || ''}
              onChange={handleNameChange}
              placeholder="Item name"
              className="min-h-[44px]"
              aria-label="Item name"
              autoFocus
            />
            <Input
              type="text"
              value={editForm.category || ''}
              onChange={handleCategoryChange}
              placeholder="Category"
              className="min-h-[44px]"
              aria-label="Category"
            />
            <Input
              type="number"
              value={editForm.estimatedValue ?? ''}
              onChange={handleValueChange}
              placeholder="Value ($)"
              className="min-h-[44px]"
              aria-label="Estimated value"
              min={0}
              step={0.01}
            />
            <div className="flex gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={onCancelEdit}
                className="flex-1 min-h-[36px]"
              >
                <X className="h-4 w-4 mr-1" />
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={onSaveEdit}
                className="flex-1 min-h-[36px]"
              >
                <Check className="h-4 w-4 mr-1" />
                Save
              </Button>
            </div>
          </div>
        ) : (
          // View mode
          <>
            <div className="flex-1 min-h-0">
              <p className="font-medium text-sm truncate" title={item.name}>
                {item.name}
              </p>
              {item.category && (
                <p className="text-xs text-muted-foreground truncate mt-0.5">
                  {item.category}
                </p>
              )}
              {item.estimatedValue !== undefined && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  ${item.estimatedValue.toLocaleString()}
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onStartEdit}
              className="w-full mt-2 min-h-[44px] gap-1"
              aria-label={`Edit ${item.name}`}
            >
              <Edit2 className="h-4 w-4" />
              Edit
            </Button>
          </>
        )}
      </div>
    </div>
  );
});

BatchReviewCard.displayName = 'BatchReviewCard';

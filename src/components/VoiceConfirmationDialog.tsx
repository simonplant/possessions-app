'use client';

import React from 'react';
import { Check, X, MapPin, Package, Edit2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { ParsedVoiceInput } from '@/lib/voice-input-parser';

export interface VoiceConfirmationDialogProps {
  /** Whether the dialog is open */
  open: boolean;
  /** Callback when the dialog should close */
  onOpenChange: (open: boolean) => void;
  /** The parsed voice input to confirm */
  parsedInput: ParsedVoiceInput | null;
  /** Available locations to match against */
  availableLocations: Array<{ id: string; name: string }>;
  /** The matched location (if any) */
  matchedLocation: { id: string; name: string } | null;
  /** Callback when the user confirms the input */
  onConfirm: (itemName: string, locationId: string | null) => void;
  /** Callback when the user cancels */
  onCancel: () => void;
  /** Callback to edit manually instead */
  onEditManually?: () => void;
}

/**
 * Dialog for confirming parsed voice input before creating an item.
 * Shows the parsed item name and location with options to confirm or edit.
 *
 * @example
 * ```tsx
 * <VoiceConfirmationDialog
 *   open={showConfirmation}
 *   onOpenChange={setShowConfirmation}
 *   parsedInput={parsedInput}
 *   availableLocations={locations}
 *   matchedLocation={matchedLocation}
 *   onConfirm={(name, locationId) => createItem(name, locationId)}
 *   onCancel={() => setShowConfirmation(false)}
 * />
 * ```
 */
export const VoiceConfirmationDialog = React.memo(function VoiceConfirmationDialog({
  open,
  onOpenChange,
  parsedInput,
  availableLocations,
  matchedLocation,
  onConfirm,
  onCancel,
  onEditManually,
}: VoiceConfirmationDialogProps) {
  const [editedItemName, setEditedItemName] = React.useState('');
  const [selectedLocationId, setSelectedLocationId] = React.useState<string | null>(null);
  const [isEditing, setIsEditing] = React.useState(false);

  // Reset state when dialog opens with new parsed input
  React.useEffect(() => {
    if (open && parsedInput) {
      setEditedItemName(parsedInput.itemName);
      setSelectedLocationId(matchedLocation?.id ?? null);
      setIsEditing(false);
    }
  }, [open, parsedInput, matchedLocation]);

  if (!parsedInput) {
    return null;
  }

  const handleConfirm = () => {
    onConfirm(editedItemName.trim(), selectedLocationId);
  };

  const handleCancel = () => {
    onCancel();
    onOpenChange(false);
  };

  const handleEditManually = () => {
    onEditManually?.();
    onOpenChange(false);
  };

  const confidencePercent = Math.round(parsedInput.confidence * 100);
  const isHighConfidence = parsedInput.confidence >= 0.8;
  const isMediumConfidence = parsedInput.confidence >= 0.6 && parsedInput.confidence < 0.8;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Confirm Voice Input
          </DialogTitle>
          <DialogDescription>
            We heard: &ldquo;{parsedInput.originalTranscript}&rdquo;
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Confidence indicator */}
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Confidence:</span>
            <span
              className={cn(
                'font-medium',
                isHighConfidence && 'text-green-600',
                isMediumConfidence && 'text-yellow-600',
                !isHighConfidence && !isMediumConfidence && 'text-orange-600'
              )}
            >
              {confidencePercent}%
            </span>
          </div>

          {/* Item name */}
          <div className="space-y-2">
            <Label htmlFor="voice-item-name" className="flex items-center gap-2">
              <Package className="h-4 w-4" />
              Item Name
            </Label>
            {isEditing ? (
              <Input
                id="voice-item-name"
                value={editedItemName}
                onChange={(e) => setEditedItemName(e.target.value)}
                placeholder="Enter item name"
                autoFocus
              />
            ) : (
              <div className="flex items-center gap-2">
                <div className="flex-1 rounded-md border bg-muted/50 px-3 py-2 text-sm">
                  {editedItemName || <span className="text-muted-foreground">No name</span>}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsEditing(true)}
                  aria-label="Edit item name"
                >
                  <Edit2 className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          {/* Location */}
          <div className="space-y-2">
            <Label htmlFor="voice-location" className="flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              Location
              {parsedInput.hasLocation && !matchedLocation && (
                <span className="text-xs text-yellow-600">
                  (&ldquo;{parsedInput.locationName}&rdquo; not found)
                </span>
              )}
            </Label>
            <select
              id="voice-location"
              value={selectedLocationId ?? ''}
              onChange={(e) => setSelectedLocationId(e.target.value || null)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">No location</option>
              {availableLocations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
            {parsedInput.hasLocation && matchedLocation && (
              <p className="text-xs text-muted-foreground">
                Matched &ldquo;{parsedInput.locationName}&rdquo; to &ldquo;
                {matchedLocation.name}&rdquo;
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row">
          {onEditManually && (
            <Button type="button" variant="outline" onClick={handleEditManually}>
              Edit Full Form
            </Button>
          )}
          <div className="flex flex-1 justify-end gap-2">
            <Button type="button" variant="ghost" onClick={handleCancel}>
              <X className="h-4 w-4" />
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={!editedItemName.trim()}
            >
              <Check className="h-4 w-4" />
              Add Item
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
});

VoiceConfirmationDialog.displayName = 'VoiceConfirmationDialog';

'use client';

import { useState, useCallback } from 'react';
import Image from 'next/image';
import { logError } from '@/lib/error-logger';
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
import { CameraCapture } from '@/components/CameraCapture';
import {
  Sparkles,
  ThumbsUp,
  Meh,
  ThumbsDown,
  Camera,
  ArrowRight,
  Loader2,
} from 'lucide-react';

type ItemCondition = 'new' | 'excellent' | 'good' | 'fair' | 'poor';

interface ConditionPhoto {
  url: string;
  takenAt: string;
  condition: ItemCondition;
  notes?: string;
}

interface ConditionUpdateModalProps {
  itemId: string;
  itemName: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  currentCondition: ItemCondition | null;
  previousPhoto: ConditionPhoto | null;
}

const CONDITION_OPTIONS: {
  value: ItemCondition;
  label: string;
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    value: 'new',
    label: 'New',
    description: 'Unused, perfect condition',
    icon: <Sparkles className="h-5 w-5" aria-hidden="true" />,
  },
  {
    value: 'excellent',
    label: 'Excellent',
    description: 'Like new, minimal wear',
    icon: <ThumbsUp className="h-5 w-5" aria-hidden="true" />,
  },
  {
    value: 'good',
    label: 'Good',
    description: 'Normal wear, fully functional',
    icon: <ThumbsUp className="h-5 w-5" aria-hidden="true" />,
  },
  {
    value: 'fair',
    label: 'Fair',
    description: 'Visible wear, works fine',
    icon: <Meh className="h-5 w-5" aria-hidden="true" />,
  },
  {
    value: 'poor',
    label: 'Poor',
    description: 'Significant wear or damage',
    icon: <ThumbsDown className="h-5 w-5" aria-hidden="true" />,
  },
];

const CONDITION_COLORS: Record<ItemCondition, string> = {
  new: 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:border-emerald-400',
  excellent: 'bg-green-100 text-green-800 border-green-300 hover:border-green-400',
  good: 'bg-blue-100 text-blue-800 border-blue-300 hover:border-blue-400',
  fair: 'bg-amber-100 text-amber-800 border-amber-300 hover:border-amber-400',
  poor: 'bg-red-100 text-red-800 border-red-300 hover:border-red-400',
};

const CONDITION_SELECTED_COLORS: Record<ItemCondition, string> = {
  new: 'bg-emerald-200 text-emerald-900 border-emerald-500 ring-2 ring-emerald-500',
  excellent: 'bg-green-200 text-green-900 border-green-500 ring-2 ring-green-500',
  good: 'bg-blue-200 text-blue-900 border-blue-500 ring-2 ring-blue-500',
  fair: 'bg-amber-200 text-amber-900 border-amber-500 ring-2 ring-amber-500',
  poor: 'bg-red-200 text-red-900 border-red-500 ring-2 ring-red-500',
};

export function ConditionUpdateModal({
  itemId,
  itemName,
  isOpen,
  onClose,
  onSuccess,
  currentCondition,
  previousPhoto,
}: ConditionUpdateModalProps) {
  const [step, setStep] = useState<'photo' | 'condition'>('photo');
  const [selectedCondition, setSelectedCondition] = useState<ItemCondition | null>(null);
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);
  const [capturedPhotoData, setCapturedPhotoData] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const handlePhotoCapture = useCallback(async (imageData: string, file: File) => {
    setIsUploading(true);
    try {
      // Upload the photo
      const formData = new FormData();
      formData.append('file', file);

      const uploadRes = await fetch(`/api/upload?itemId=${itemId}`, {
        method: 'POST',
        body: formData,
      });

      if (!uploadRes.ok) {
        throw new Error('Failed to upload photo');
      }

      const uploadData = await uploadRes.json();
      setCapturedPhotoUrl(uploadData.data.url);
      setCapturedPhotoData(`data:${file.type};base64,${imageData}`);
      setStep('condition');
    } catch (error) {
      logError(error, {
        componentName: 'ConditionUpdateModal',
        userAction: 'uploadPhoto',
        metadata: { itemId },
      });
      alert('Failed to upload photo. Please try again.');
    } finally {
      setIsUploading(false);
    }
  }, [itemId]);

  const handleSkipPhoto = useCallback(() => {
    setStep('condition');
  }, []);

  const handleSubmit = async () => {
    if (!selectedCondition) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/items/${itemId}/condition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          condition: selectedCondition,
          photoUrl: capturedPhotoUrl || undefined,
          notes: notes.trim() || undefined,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to update condition');
      }

      onSuccess();
      handleClose();
    } catch (error) {
      logError(error, {
        componentName: 'ConditionUpdateModal',
        userAction: 'updateCondition',
        metadata: { itemId, condition: selectedCondition },
      });
      alert(error instanceof Error ? error.message : 'Failed to update condition');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setStep('photo');
    setSelectedCondition(null);
    setCapturedPhotoUrl(null);
    setCapturedPhotoData(null);
    setNotes('');
    onClose();
  };

  const handleBack = () => {
    setStep('photo');
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent
        className="sm:max-w-2xl max-h-[90vh] overflow-y-auto"
        aria-describedby="condition-update-description"
      >
        <DialogHeader>
          <DialogTitle id="condition-update-title">
            Update Condition: {itemName}
          </DialogTitle>
          <DialogDescription id="condition-update-description">
            {step === 'photo'
              ? 'Take a photo to document the current condition'
              : 'Select the new condition rating and add optional notes'}
          </DialogDescription>
        </DialogHeader>

        {step === 'photo' && (
          <div className="space-y-6">
            {/* Side-by-side photo comparison */}
            {previousPhoto && (
              <div className="space-y-2">
                <h3 className="text-sm font-medium text-muted-foreground">Previous Condition</h3>
                <div className="relative aspect-video max-h-48 w-full overflow-hidden rounded-lg border bg-muted">
                  <Image
                    src={previousPhoto.url}
                    alt={`Previous condition: ${previousPhoto.condition}`}
                    fill
                    className="object-contain"
                    sizes="(max-width: 768px) 100vw, 50vw"
                  />
                  <div className="absolute bottom-2 left-2">
                    <Badge
                      className={CONDITION_COLORS[previousPhoto.condition]}
                      aria-label={`Previous condition was ${previousPhoto.condition}`}
                    >
                      {previousPhoto.condition}
                    </Badge>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Taken {new Date(previousPhoto.takenAt).toLocaleDateString()}
                </p>
              </div>
            )}

            {/* Camera capture */}
            <div className="space-y-2">
              <h3 className="text-sm font-medium">
                {previousPhoto ? 'New Condition Photo' : 'Capture Condition Photo'}
              </h3>
              {isUploading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  <span className="ml-2 text-sm text-muted-foreground">Uploading photo...</span>
                </div>
              ) : (
                <CameraCapture
                  onCapture={handlePhotoCapture}
                  label="Take Condition Photo"
                />
              )}
            </div>

            {/* Skip photo option */}
            <div className="text-center">
              <Button
                type="button"
                variant="ghost"
                onClick={handleSkipPhoto}
                className="min-h-[44px] text-muted-foreground"
                aria-label="Skip photo and proceed to condition selection"
              >
                Skip photo, just update condition
              </Button>
            </div>
          </div>
        )}

        {step === 'condition' && (
          <div className="space-y-6">
            {/* Side-by-side comparison: Previous vs New */}
            {(previousPhoto || capturedPhotoData) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Previous photo */}
                {previousPhoto && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                      <span>Before</span>
                      {currentCondition && (
                        <Badge
                          variant="outline"
                          className={CONDITION_COLORS[currentCondition]}
                          aria-label={`Previous condition: ${currentCondition}`}
                        >
                          {currentCondition}
                        </Badge>
                      )}
                    </h3>
                    <div className="relative aspect-square w-full overflow-hidden rounded-lg border bg-muted">
                      <Image
                        src={previousPhoto.url}
                        alt="Previous condition"
                        fill
                        className="object-cover"
                        sizes="(max-width: 768px) 100vw, 50vw"
                      />
                    </div>
                  </div>
                )}

                {/* New photo */}
                {capturedPhotoData && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                      <span>After</span>
                      {selectedCondition && (
                        <Badge
                          variant="outline"
                          className={CONDITION_COLORS[selectedCondition]}
                          aria-label={`New condition: ${selectedCondition}`}
                        >
                          {selectedCondition}
                        </Badge>
                      )}
                    </h3>
                    <div className="relative aspect-square w-full overflow-hidden rounded-lg border bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={capturedPhotoData}
                        alt="New condition"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>
                )}

                {/* Arrow indicator for transition (only on larger screens) */}
                {previousPhoto && capturedPhotoData && (
                  <div
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-background border shadow-sm"
                    aria-hidden="true"
                  >
                    <ArrowRight className="h-5 w-5 text-muted-foreground" />
                  </div>
                )}
              </div>
            )}

            {/* Condition selector */}
            <div className="space-y-3">
              <label
                id="condition-label"
                className="block text-sm font-medium"
              >
                New Condition <span className="text-destructive">*</span>
              </label>
              <div
                className="grid grid-cols-1 sm:grid-cols-5 gap-2"
                role="radiogroup"
                aria-labelledby="condition-label"
                aria-required="true"
              >
                {CONDITION_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setSelectedCondition(option.value)}
                    className={`flex flex-col items-center p-3 rounded-lg border-2 transition-all min-h-[44px] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary ${
                      selectedCondition === option.value
                        ? CONDITION_SELECTED_COLORS[option.value]
                        : `border-muted ${CONDITION_COLORS[option.value].split(' ').slice(0, 2).join(' ')} hover:border-muted-foreground`
                    }`}
                    role="radio"
                    aria-checked={selectedCondition === option.value}
                    aria-label={`${option.label}: ${option.description}`}
                  >
                    {option.icon}
                    <span className="text-sm font-medium mt-1">{option.label}</span>
                    <span className="text-xs text-center mt-0.5 opacity-75 hidden sm:block">
                      {option.description}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Notes field */}
            <div className="space-y-2">
              <label
                htmlFor="condition-notes"
                className="block text-sm font-medium"
              >
                Notes <span className="text-muted-foreground">(optional)</span>
              </label>
              <textarea
                id="condition-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full min-h-[80px] px-3 py-2 border rounded-md text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                placeholder="Describe any damage, wear, or changes..."
                aria-describedby="notes-help"
                rows={3}
              />
              <p id="notes-help" className="text-xs text-muted-foreground">
                Describe any visible damage, wear patterns, or why the condition changed
              </p>
            </div>
          </div>
        )}

        <DialogFooter className="flex-col sm:flex-row gap-2">
          {step === 'condition' && (
            <Button
              type="button"
              variant="outline"
              onClick={handleBack}
              className="min-h-[44px] w-full sm:w-auto"
              disabled={isSubmitting}
            >
              <Camera className="h-4 w-4 mr-2" aria-hidden="true" />
              Change Photo
            </Button>
          )}
          <div className="flex gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              className="min-h-[44px] flex-1 sm:flex-none"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            {step === 'condition' && (
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={!selectedCondition || isSubmitting}
                className="min-h-[44px] flex-1 sm:flex-none"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden="true" />
                    Saving...
                  </>
                ) : (
                  'Update Condition'
                )}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

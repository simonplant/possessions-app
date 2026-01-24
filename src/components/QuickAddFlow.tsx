'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Camera,
  X,
  Check,
  Loader2,
  Sparkles,
  Plus,
  FileEdit,
  WifiOff,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { compressImage } from '@/lib/capture-performance';
import { logWarning, logError } from '@/lib/error-logger';

interface QuickAddFlowProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (itemId: string) => void;
  defaultLocationId?: string;
  defaultAreaId?: string;
}

type FlowState = 'camera' | 'name-input' | 'saving' | 'success' | 'offline-queued';

/**
 * QuickAddFlow - Ultra-fast photo + name capture
 *
 * UX-002: Quick capture mode - Photo + name only, AI fills rest later
 *
 * Flow:
 * 1. Camera opens immediately
 * 2. User takes photo
 * 3. Show minimal form: name only (with AI-suggested placeholder)
 * 4. Save as DRAFT state immediately
 * 5. AI processes in background to extract category, value, etc.
 * 6. Show 'Complete later' / 'Add another' prompts
 *
 * Target: Complete capture in under 15 seconds
 */
export function QuickAddFlow({
  isOpen,
  onClose,
  onSuccess,
  defaultLocationId,
  defaultAreaId,
}: QuickAddFlowProps) {
  const router = useRouter();
  const [flowState, setFlowState] = useState<FlowState>('camera');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [aiSuggestedName, setAiSuggestedName] = useState<string | null>(null);
  const [savedItemId, setSavedItemId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const flowStartRef = useRef<number>(0);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Auto-trigger camera when flow opens
  useEffect(() => {
    if (isOpen && flowState === 'camera') {
      flowStartRef.current = performance.now();
      // Small delay to ensure DOM is ready
      const timer = setTimeout(() => {
        fileInputRef.current?.click();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen, flowState]);

  // Reset state when closed
  useEffect(() => {
    if (!isOpen) {
      setFlowState('camera');
      setCapturedImage(null);
      setItemName('');
      setAiSuggestedName(null);
      setSavedItemId(null);
      setError(null);
      setIsAnalyzing(false);
    }
  }, [isOpen]);

  // Focus name input when entering name-input state
  useEffect(() => {
    if (flowState === 'name-input') {
      const timer = setTimeout(() => {
        nameInputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [flowState]);

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) {
        onClose();
        return;
      }

      // Read and compress image
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64WithPrefix = event.target?.result as string;
        const base64Data = base64WithPrefix.split(',')[1];

        // Compress for faster upload
        let finalData = base64Data;
        try {
          const result = await compressImage(base64Data, 300);
          finalData = result.data;
        } catch {
          logWarning('Image compression failed, using original', {
            componentName: 'QuickAddFlow',
          });
        }

        setCapturedImage(`data:image/jpeg;base64,${finalData}`);

        // Check if offline
        if (!navigator.onLine) {
          // Queue for later
          await queueOfflineCapture(finalData, defaultLocationId, defaultAreaId);
          setFlowState('offline-queued');
          return;
        }

        // Move to name input
        setFlowState('name-input');

        // Start quick AI analysis in background to get name suggestion
        setIsAnalyzing(true);
        try {
          const response = await fetch('/api/vision/analyze-sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageData: finalData,
              mode: 'single',
            }),
          });

          if (response.ok) {
            const result = await response.json();
            if (result.data && result.data.length > 0 && result.data[0].name) {
              setAiSuggestedName(result.data[0].name);
            }
          }
        } catch (err) {
          // Non-critical - just log and continue
          logWarning('Quick AI name suggestion failed', {
            componentName: 'QuickAddFlow',
            metadata: { error: err instanceof Error ? err.message : String(err) },
          });
        } finally {
          setIsAnalyzing(false);
        }
      };
      reader.readAsDataURL(file);
    },
    [onClose, defaultLocationId, defaultAreaId]
  );

  const handleSave = useCallback(async () => {
    if (!capturedImage) return;

    // Use entered name, AI suggestion, or default
    const finalName = itemName.trim() || aiSuggestedName || 'Unlabeled item';

    setFlowState('saving');
    setError(null);

    try {
      // First upload the image
      const blob = await fetch(capturedImage).then((r) => r.blob());
      const formData = new FormData();
      formData.append('file', blob, 'capture.jpg');

      const uploadResponse = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (!uploadResponse.ok) {
        throw new Error('Upload failed');
      }

      const uploadResult = await uploadResponse.json();
      const imageUrl = uploadResult.data?.url;

      // Create the item as DRAFT
      const itemResponse = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: finalName,
          currentLocationId: defaultLocationId,
          currentAreaId: defaultAreaId,
          images: imageUrl ? [imageUrl] : [],
          state: 'DRAFT',
          aiExtractedData: {
            capturedAt: new Date().toISOString(),
            captureMethod: 'quick-add',
            pendingAiAnalysis: true,
          },
        }),
      });

      if (!itemResponse.ok) {
        const errorData = await itemResponse.json();
        throw new Error(errorData.error || 'Failed to create item');
      }

      const itemResult = await itemResponse.json();
      const itemId = itemResult.data.id;
      setSavedItemId(itemId);

      // Queue background AI analysis to fill in category, value, etc.
      if (imageUrl) {
        try {
          await fetch('/api/vision/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageUrl,
              itemId,
            }),
          });
        } catch {
          // Non-critical - background analysis can be retried
          logWarning('Failed to queue background AI analysis', {
            componentName: 'QuickAddFlow',
            metadata: { itemId },
          });
        }
      }

      setFlowState('success');
      onSuccess?.(itemId);
    } catch (err) {
      logError(err, {
        componentName: 'QuickAddFlow',
        userAction: 'saveItem',
      });
      setError(err instanceof Error ? err.message : 'Failed to save item');
      setFlowState('name-input');
    }
  }, [capturedImage, itemName, aiSuggestedName, defaultLocationId, defaultAreaId, onSuccess]);

  const handleUseSuggestion = useCallback(() => {
    if (aiSuggestedName) {
      setItemName(aiSuggestedName);
    }
  }, [aiSuggestedName]);

  const handleAddAnother = useCallback(() => {
    // Reset for batch mode
    setCapturedImage(null);
    setItemName('');
    setAiSuggestedName(null);
    setSavedItemId(null);
    setError(null);
    setFlowState('camera');
    // Trigger camera again
    setTimeout(() => {
      fileInputRef.current?.click();
    }, 100);
  }, []);

  const handleGoToDrafts = useCallback(() => {
    router.push('/drafts');
    onClose();
  }, [router, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        capture="environment"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Close button */}
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 z-10 p-2 rounded-full bg-background/80 hover:bg-background"
        aria-label="Close"
      >
        <X className="h-6 w-6" />
      </button>

      <div className="h-full flex flex-col items-center justify-center p-4">
        {/* Camera State */}
        {flowState === 'camera' && (
          <div className="text-center space-y-4">
            <div className="h-20 w-20 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
              <Camera className="h-10 w-10 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-semibold">Quick Add</h2>
              <p className="text-muted-foreground">Snap a photo to add an item fast</p>
            </div>
            <Button onClick={() => fileInputRef.current?.click()}>
              <Camera className="h-4 w-4 mr-2" />
              Open Camera
            </Button>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        )}

        {/* Name Input State */}
        {flowState === 'name-input' && (
          <div className="w-full max-w-sm space-y-6">
            {/* Photo Preview */}
            {capturedImage && (
              <div className="relative mx-auto w-32 h-32 rounded-lg overflow-hidden bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={capturedImage} alt="Captured" className="w-full h-full object-cover" />
              </div>
            )}

            {/* Name Input */}
            <div className="space-y-2">
              <label htmlFor="item-name" className="text-sm font-medium">
                What is this item?
              </label>
              <div className="flex gap-2">
                <Input
                  ref={nameInputRef}
                  id="item-name"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder={aiSuggestedName || 'Enter item name...'}
                  className="flex-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleSave();
                    }
                  }}
                />
                {aiSuggestedName && !itemName && (
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleUseSuggestion}
                    title={`Use AI suggestion: ${aiSuggestedName}`}
                    disabled={isAnalyzing}
                  >
                    {isAnalyzing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4 text-primary" />
                    )}
                  </Button>
                )}
              </div>
              {aiSuggestedName && !itemName && (
                <p className="text-sm text-muted-foreground flex items-center gap-1">
                  <Sparkles className="h-3 w-3" />
                  AI suggests: {aiSuggestedName}
                </p>
              )}
              {isAnalyzing && !aiSuggestedName && (
                <p className="text-sm text-muted-foreground flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Getting AI suggestion...
                </p>
              )}
            </div>

            {error && (
              <p className="text-sm text-destructive bg-destructive/10 p-2 rounded">{error}</p>
            )}

            {/* Action Buttons */}
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={onClose}>
                Cancel
              </Button>
              <Button className="flex-1" onClick={handleSave}>
                <Check className="h-4 w-4 mr-2" />
                Save Draft
              </Button>
            </div>

            <p className="text-xs text-center text-muted-foreground">
              AI will fill in category, value, and more in the background
            </p>
          </div>
        )}

        {/* Saving State */}
        {flowState === 'saving' && (
          <div className="text-center space-y-4">
            <Loader2 className="h-12 w-12 mx-auto animate-spin text-primary" />
            <p className="text-muted-foreground">Saving...</p>
          </div>
        )}

        {/* Success State */}
        {flowState === 'success' && (
          <div className="text-center space-y-6">
            <div className="relative">
              <div className="h-20 w-20 mx-auto rounded-full bg-green-100 flex items-center justify-center animate-in zoom-in duration-300">
                <Check className="h-10 w-10 text-green-600" />
              </div>
              <div className="absolute inset-0 h-20 w-20 mx-auto rounded-full border-4 border-green-500 animate-ping opacity-25" />
            </div>

            <div>
              <h2 className="text-xl font-semibold text-green-700">Saved as Draft!</h2>
              <p className="text-sm text-muted-foreground mt-1">
                AI is analyzing your photo in the background
              </p>
            </div>

            <div className="flex flex-col gap-2 w-full max-w-xs mx-auto">
              <Button onClick={handleAddAnother}>
                <Plus className="h-4 w-4 mr-2" />
                Add Another
              </Button>
              <Button variant="outline" onClick={handleGoToDrafts}>
                <FileEdit className="h-4 w-4 mr-2" />
                Complete Later
              </Button>
              {savedItemId && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    router.push(`/items/${savedItemId}/edit`);
                    onClose();
                  }}
                >
                  Edit Now
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Offline Queued State */}
        {flowState === 'offline-queued' && (
          <div className="text-center space-y-6">
            <div className="h-20 w-20 mx-auto rounded-full bg-amber-100 flex items-center justify-center">
              <WifiOff className="h-10 w-10 text-amber-600" />
            </div>

            <div>
              <h2 className="text-xl font-semibold text-amber-700">Saved Offline</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Your photo has been saved. It will be processed when you&apos;re back online.
              </p>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose}>
                Done
              </Button>
              <Button onClick={handleAddAnother}>
                <Plus className="h-4 w-4 mr-2" />
                Add Another
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Queue capture for offline processing
 * Stores in IndexedDB via Dexie for later sync
 */
async function queueOfflineCapture(
  imageData: string,
  locationId?: string,
  areaId?: string
): Promise<void> {
  try {
    // Dynamic import to avoid SSR issues
    const { getLocalDB } = await import('@/lib/local-db');
    const db = getLocalDB();

    if (!db) {
      throw new Error('Local database not available');
    }

    await db.pendingCaptures.add({
      imageData,
      locationId,
      areaId,
      capturedAt: new Date().toISOString(),
      status: 'pending',
    });
  } catch (err) {
    logError(err, {
      componentName: 'QuickAddFlow',
      userAction: 'queueOfflineCapture',
    });
    throw err;
  }
}

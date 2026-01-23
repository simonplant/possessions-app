'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Camera,
  X,
  Check,
  Loader2,
  MapPin,
  DollarSign,
  Tag,
  Sparkles,
  Plus,
  Edit2,
  WifiOff,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { compressImage } from '@/lib/capture-performance';
import { logWarning, logError } from '@/lib/error-logger';

interface DetectedItem {
  name: string;
  category?: string;
  subCategory?: string;
  estimatedValue?: number;
  condition?: string;
  features?: string[];
  confidence?: number;
}

interface QuickCaptureFlowProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (itemId: string) => void;
  defaultLocationId?: string;
  defaultAreaId?: string;
  /** UX-024: Show enhanced celebration for first item capture */
  isFirstItem?: boolean;
}

type FlowState = 'camera' | 'analyzing' | 'confirm' | 'saving' | 'success' | 'offline-queued';

/**
 * QuickCaptureFlow - One-tap AI capture flow
 *
 * AI-CAP-001: Photo to complete item in 10 seconds
 *
 * Flow:
 * 1. Camera opens immediately (target: <500ms)
 * 2. User takes photo
 * 3. AI analyzes in <3 seconds
 * 4. Show pre-filled card (Name, Category, Value, Location)
 * 5. User taps Confirm or Edit (target: 80% just confirm)
 * 6. Save immediately, show success
 * 7. Offer "Add another" for batch mode
 */
export function QuickCaptureFlow({
  isOpen,
  onClose,
  onSuccess,
  defaultLocationId,
  defaultAreaId,
  isFirstItem = false,
}: QuickCaptureFlowProps) {
  const router = useRouter();
  const [flowState, setFlowState] = useState<FlowState>('camera');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [detectedItem, setDetectedItem] = useState<DetectedItem | null>(null);
  const [savedItemId, setSavedItemId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timings, setTimings] = useState<{ capture?: number; analysis?: number; total?: number }>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const flowStartRef = useRef<number>(0);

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
      setDetectedItem(null);
      setSavedItemId(null);
      setError(null);
      setTimings({});
    }
  }, [isOpen]);

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) {
        onClose();
        return;
      }

      const captureTime = performance.now() - flowStartRef.current;
      setTimings((t) => ({ ...t, capture: captureTime }));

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
            componentName: 'QuickCaptureFlow',
          });
        }

        setCapturedImage(`data:image/jpeg;base64,${finalData}`);

        // Check if online
        if (!navigator.onLine) {
          // Queue for later
          await queueOfflineCapture(finalData, defaultLocationId, defaultAreaId);
          setFlowState('offline-queued');
          return;
        }

        // Start AI analysis
        setFlowState('analyzing');
        const analysisStart = performance.now();

        try {
          const response = await fetch('/api/vision/analyze-sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageData: finalData,
              mode: 'single',
            }),
          });

          if (!response.ok) {
            throw new Error('Analysis failed');
          }

          const result = await response.json();
          const analysisTime = performance.now() - analysisStart;
          setTimings((t) => ({ ...t, analysis: analysisTime }));

          if (result.data && result.data.length > 0) {
            setDetectedItem(result.data[0]);
            setFlowState('confirm');
          } else {
            // No item detected - go to manual entry
            setDetectedItem({ name: 'New Item' });
            setFlowState('confirm');
          }
        } catch (err) {
          logError(err, {
            componentName: 'QuickCaptureFlow',
            userAction: 'analyzeImage',
          });
          setError('Failed to analyze image. Please try again.');
          setFlowState('camera');
        }
      };
      reader.readAsDataURL(file);
    },
    [onClose, defaultLocationId, defaultAreaId]
  );

  const handleConfirm = useCallback(async () => {
    if (!detectedItem || !capturedImage) return;

    setFlowState('saving');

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

      // Create the item
      const itemResponse = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: detectedItem.name,
          category: detectedItem.category,
          subCategory: detectedItem.subCategory,
          value: detectedItem.estimatedValue,
          condition: detectedItem.condition,
          currentLocationId: defaultLocationId,
          currentAreaId: defaultAreaId,
          images: imageUrl ? [imageUrl] : [],
          aiExtractedData: {
            ...detectedItem,
            capturedAt: new Date().toISOString(),
            captureMethod: 'quick-capture',
          },
          state: 'ACTIVE',
        }),
      });

      if (!itemResponse.ok) {
        const errorData = await itemResponse.json();
        throw new Error(errorData.error || 'Failed to create item');
      }

      const itemResult = await itemResponse.json();
      setSavedItemId(itemResult.data.id);

      const totalTime = performance.now() - flowStartRef.current;
      setTimings((t) => ({ ...t, total: totalTime }));

      setFlowState('success');
      onSuccess?.(itemResult.data.id);
    } catch (err) {
      logError(err, {
        componentName: 'QuickCaptureFlow',
        userAction: 'saveItem',
      });
      setError(err instanceof Error ? err.message : 'Failed to save item');
      setFlowState('confirm');
    }
  }, [detectedItem, capturedImage, defaultLocationId, defaultAreaId, onSuccess]);

  const handleEdit = useCallback(() => {
    // Navigate to full edit form with pre-filled data
    if (savedItemId) {
      router.push(`/items/${savedItemId}/edit`);
    } else {
      // Navigate to new item form with captured image
      router.push('/items/new');
    }
    onClose();
  }, [router, savedItemId, onClose]);

  // AI-CAP-001: "Add manually" escape hatch for users who prefer the empty form
  const handleAddManually = useCallback(() => {
    router.push('/items/new?mode=manual');
    onClose();
  }, [router, onClose]);

  const handleAddAnother = useCallback(() => {
    // Reset for batch mode
    setCapturedImage(null);
    setDetectedItem(null);
    setSavedItemId(null);
    setError(null);
    setFlowState('camera');
    // Trigger camera again
    setTimeout(() => {
      fileInputRef.current?.click();
    }, 100);
  }, []);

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
              <h2 className="text-xl font-semibold">Quick Capture</h2>
              <p className="text-muted-foreground">Take a photo to add an item</p>
            </div>
            <Button onClick={() => fileInputRef.current?.click()}>
              <Camera className="h-4 w-4 mr-2" />
              Open Camera
            </Button>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {/* AI-CAP-001: Add manually escape hatch */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleAddManually}
                className="text-sm text-muted-foreground hover:text-foreground underline-offset-4 hover:underline transition-colors"
              >
                or add manually without photo
              </button>
            </div>
          </div>
        )}

        {/* Analyzing State */}
        {flowState === 'analyzing' && (
          <div className="text-center space-y-4">
            {capturedImage && (
              <div className="relative mx-auto w-48 h-48 rounded-lg overflow-hidden bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={capturedImage} alt="Captured" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-background/50 flex items-center justify-center">
                  <div className="text-center">
                    <Loader2 className="h-8 w-8 mx-auto animate-spin text-primary" />
                    <p className="text-sm font-medium mt-2">Analyzing...</p>
                  </div>
                </div>
              </div>
            )}
            <div className="flex items-center justify-center gap-2 text-muted-foreground">
              <Sparkles className="h-4 w-4" />
              <span className="text-sm">AI is identifying your item</span>
            </div>
          </div>
        )}

        {/* Confirm State */}
        {flowState === 'confirm' && detectedItem && (
          <Card className="w-full max-w-sm">
            <CardHeader className="pb-3">
              <div className="flex items-start gap-3">
                {capturedImage && (
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-muted flex-shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={capturedImage} alt="Captured" className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <CardTitle className="text-lg truncate">{detectedItem.name}</CardTitle>
                  {detectedItem.confidence && (
                    <Badge variant="outline" className="mt-1">
                      {Math.round(detectedItem.confidence * 100)}% confident
                    </Badge>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {detectedItem.category && (
                <div className="flex items-center gap-2 text-sm">
                  <Tag className="h-4 w-4 text-muted-foreground" />
                  <span>{detectedItem.category}</span>
                  {detectedItem.subCategory && (
                    <span className="text-muted-foreground">/ {detectedItem.subCategory}</span>
                  )}
                </div>
              )}

              {detectedItem.estimatedValue && (
                <div className="flex items-center gap-2 text-sm">
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                  <span>${detectedItem.estimatedValue.toLocaleString()}</span>
                  <span className="text-muted-foreground">estimated</span>
                </div>
              )}

              {(defaultLocationId || defaultAreaId) && (
                <div className="flex items-center gap-2 text-sm">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">Will be saved to current location</span>
                </div>
              )}

              {detectedItem.features && detectedItem.features.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {detectedItem.features.slice(0, 4).map((feature, i) => (
                    <Badge key={i} variant="secondary" className="text-xs">
                      {feature}
                    </Badge>
                  ))}
                </div>
              )}

              {error && (
                <p className="text-sm text-destructive bg-destructive/10 p-2 rounded">{error}</p>
              )}

              <div className="flex gap-2 pt-2">
                <Button variant="outline" className="flex-1" onClick={handleEdit}>
                  <Edit2 className="h-4 w-4 mr-2" />
                  Edit
                </Button>
                <Button className="flex-1" onClick={handleConfirm}>
                  <Check className="h-4 w-4 mr-2" />
                  Confirm
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Saving State */}
        {flowState === 'saving' && (
          <div className="text-center space-y-4">
            <Loader2 className="h-12 w-12 mx-auto animate-spin text-primary" />
            <p className="text-muted-foreground">Saving item...</p>
          </div>
        )}

        {/* Success State - UX-024: Enhanced celebration for first item */}
        {flowState === 'success' && (
          <div className="text-center space-y-6">
            <div className="relative">
              <div
                className={`h-20 w-20 mx-auto rounded-full flex items-center justify-center animate-in zoom-in duration-300 ${
                  isFirstItem ? 'bg-primary/10' : 'bg-green-100'
                }`}
              >
                {isFirstItem ? (
                  <Sparkles className="h-10 w-10 text-primary" />
                ) : (
                  <Check className="h-10 w-10 text-green-600" />
                )}
              </div>
              {/* Success animation ring */}
              <div
                className={`absolute inset-0 h-20 w-20 mx-auto rounded-full border-4 animate-ping opacity-25 ${
                  isFirstItem ? 'border-primary' : 'border-green-500'
                }`}
              />
              {/* Extra celebration rings for first item */}
              {isFirstItem && (
                <>
                  <div
                    className="absolute -inset-2 h-24 w-24 mx-auto rounded-full border-2 border-primary/40 animate-ping opacity-30"
                    style={{ animationDelay: '150ms' }}
                  />
                  <div
                    className="absolute -inset-4 h-28 w-28 mx-auto rounded-full border border-primary/20 animate-ping opacity-20"
                    style={{ animationDelay: '300ms' }}
                  />
                </>
              )}
            </div>

            <div>
              <h2
                className={`text-xl font-semibold ${
                  isFirstItem ? 'text-primary' : 'text-green-700'
                }`}
              >
                {isFirstItem ? "Congratulations! You're all set!" : 'Item Added!'}
              </h2>
              {isFirstItem && (
                <p className="text-muted-foreground mt-2">
                  Your first item has been added to your inventory.
                </p>
              )}
              {timings.total && (
                <p className="text-sm text-muted-foreground mt-1">
                  Completed in {(timings.total / 1000).toFixed(1)}s
                </p>
              )}
            </div>

            <div className="flex gap-2 justify-center">
              {savedItemId && (
                <Button
                  variant={isFirstItem ? 'default' : 'outline'}
                  onClick={() => {
                    router.push(`/items/${savedItemId}`);
                    onClose();
                  }}
                >
                  View Item
                </Button>
              )}
              <Button variant={isFirstItem ? 'outline' : 'default'} onClick={handleAddAnother}>
                <Plus className="h-4 w-4 mr-2" />
                Add Another
              </Button>
            </div>

            {!isFirstItem && (
              <Button variant="ghost" size="sm" onClick={onClose}>
                Done
              </Button>
            )}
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
                Your photo has been saved. It will be analyzed when you&apos;re back online.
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
      componentName: 'QuickCaptureFlow',
      userAction: 'queueOfflineCapture',
    });
    throw err;
  }
}

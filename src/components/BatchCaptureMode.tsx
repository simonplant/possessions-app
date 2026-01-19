'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import {
  Camera,
  X,
  Check,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { compressImage } from '@/lib/capture-performance';
import { logWarning, logError } from '@/lib/error-logger';

/**
 * Captured photo with metadata for batch processing
 */
export interface CapturedPhoto {
  id: string;
  imageData: string; // base64 image data
  thumbnail: string; // smaller version for strip display
  capturedAt: number;
  aiProcessing: 'pending' | 'processing' | 'complete' | 'error';
  aiResult?: {
    name?: string;
    category?: string;
    estimatedValue?: number;
    confidence?: number;
  };
  error?: string;
}

/**
 * Default location setting for entire batch
 */
export interface BatchLocation {
  propertyId?: string;
  propertyName?: string;
  locationId?: string;
  locationName?: string;
}

interface BatchCaptureModeProps {
  /** Called when batch capture is complete with all captured photos */
  onComplete: (photos: CapturedPhoto[], location: BatchLocation) => void;
  /** Called when user cancels batch capture */
  onCancel: (photos: CapturedPhoto[], location: BatchLocation) => void;
  /** Optional initial location for the batch */
  initialLocation?: BatchLocation;
  /** Available properties for location picker */
  properties?: Array<{
    id: string;
    name: string;
    locations?: Array<{ id: string; name: string }>;
  }>;
  /** Enable AI processing for each photo (default: true) */
  enableAIProcessing?: boolean;
  /** Target size in KB for compression (default: 500) */
  targetSizeKB?: number;
}

// Storage key for preserving batch state on interruption
const BATCH_STATE_KEY = 'possessions_batch_capture_state';

/**
 * Save batch state to localStorage for interruption recovery
 */
function saveBatchState(photos: CapturedPhoto[], location: BatchLocation): void {
  try {
    // Only save non-thumbnail data to reduce storage size
    const stateToSave = {
      photos: photos.map((p) => ({
        id: p.id,
        imageData: p.imageData,
        capturedAt: p.capturedAt,
        aiProcessing: p.aiProcessing,
        aiResult: p.aiResult,
        error: p.error,
      })),
      location,
      savedAt: Date.now(),
    };
    localStorage.setItem(BATCH_STATE_KEY, JSON.stringify(stateToSave));
  } catch {
    // Ignore localStorage errors - state save is best-effort
  }
}

/**
 * Load saved batch state from localStorage
 */
function loadBatchState(): {
  photos: CapturedPhoto[];
  location: BatchLocation;
} | null {
  try {
    const saved = localStorage.getItem(BATCH_STATE_KEY);
    if (!saved) return null;

    const parsed = JSON.parse(saved);

    // Only restore if saved within last 24 hours
    if (Date.now() - parsed.savedAt > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(BATCH_STATE_KEY);
      return null;
    }

    // Regenerate thumbnails from image data
    const photos: CapturedPhoto[] = parsed.photos.map((p: Omit<CapturedPhoto, 'thumbnail'>) => ({
      ...p,
      thumbnail: p.imageData, // Use same data for thumbnail (simplified)
    }));

    return { photos, location: parsed.location || {} };
  } catch {
    // Ignore localStorage errors - state load is best-effort
    return null;
  }
}

/**
 * Clear saved batch state
 */
function clearBatchState(): void {
  try {
    localStorage.removeItem(BATCH_STATE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Generate a unique ID for captured photos
 */
function generatePhotoId(): string {
  return `photo_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Create thumbnail from base64 image
 */
async function createThumbnail(imageData: string, maxSize: number = 150): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Failed to get canvas context'));
          return;
        }

        // Calculate thumbnail size maintaining aspect ratio
        const aspectRatio = img.width / img.height;
        let width = maxSize;
        let height = maxSize;

        if (aspectRatio > 1) {
          height = maxSize / aspectRatio;
        } else {
          width = maxSize * aspectRatio;
        }

        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        const thumbnail = canvas.toDataURL('image/jpeg', 0.7).split(',')[1];
        resolve(thumbnail);
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = `data:image/jpeg;base64,${imageData}`;
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * BatchCaptureMode Component
 *
 * Enables rapid multi-photo capture with continuous camera feed.
 * B2-001: Batch capture mode - Rapid multi-photo capture
 *
 * Features:
 * - Continuous camera feed between captures
 * - Thumbnail strip showing captured photos
 * - Queue photos for AI processing
 * - Default location for entire batch
 * - Capture count display
 * - Batch cancellation with save option
 * - State preservation on interruption (localStorage)
 * - Camera permission handling
 */
export function BatchCaptureMode({
  onComplete,
  onCancel,
  initialLocation,
  properties = [],
  enableAIProcessing = true,
  targetSizeKB = 500,
}: BatchCaptureModeProps) {
  // Captured photos state
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [location, setLocation] = useState<BatchLocation>(initialLocation || {});

  // Camera state
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraReady, setCameraReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);

  // UI state
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const aiProcessingQueueRef = useRef<string[]>([]);
  const isProcessingRef = useRef(false);

  // Load saved state on mount
  useEffect(() => {
    const savedState = loadBatchState();
    if (savedState && savedState.photos.length > 0) {
      setPhotos(savedState.photos);
      setLocation(savedState.location);
      // Resume AI processing for pending items
      savedState.photos
        .filter((p) => p.aiProcessing === 'pending' || p.aiProcessing === 'processing')
        .forEach((p) => {
          if (!aiProcessingQueueRef.current.includes(p.id)) {
            aiProcessingQueueRef.current.push(p.id);
          }
        });
    }
    // Mark camera as ready after initial load
    setCameraReady(true);
  }, []);

  // Save state whenever photos or location changes
  useEffect(() => {
    if (photos.length > 0) {
      saveBatchState(photos, location);
    }
  }, [photos, location]);

  // Process AI queue
  useEffect(() => {
    if (!enableAIProcessing) return;

    const processQueue = async () => {
      if (isProcessingRef.current || aiProcessingQueueRef.current.length === 0) {
        return;
      }

      isProcessingRef.current = true;
      const photoId = aiProcessingQueueRef.current.shift();

      if (!photoId) {
        isProcessingRef.current = false;
        return;
      }

      // Update photo status to processing
      setPhotos((prev) =>
        prev.map((p) => (p.id === photoId ? { ...p, aiProcessing: 'processing' as const } : p))
      );

      try {
        // Find the photo data
        const photo = photos.find((p) => p.id === photoId);
        if (!photo) {
          isProcessingRef.current = false;
          processQueue();
          return;
        }

        const response = await fetch('/api/vision/analyze-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageData: photo.imageData,
            mode: 'single',
          }),
        });

        if (!response.ok) {
          throw new Error('Failed to analyze image');
        }

        const data = await response.json();
        const item = data.items?.[0];

        // Update photo with AI result
        setPhotos((prev) =>
          prev.map((p) =>
            p.id === photoId
              ? {
                  ...p,
                  aiProcessing: 'complete' as const,
                  aiResult: item
                    ? {
                        name: item.name,
                        category: item.category,
                        estimatedValue: item.estimatedValue,
                        confidence: item.confidence,
                      }
                    : undefined,
                }
              : p
          )
        );
      } catch (err) {
        logError(err, { componentName: 'BatchCaptureMode', userAction: 'processAI' });
        setPhotos((prev) =>
          prev.map((p) =>
            p.id === photoId
              ? {
                  ...p,
                  aiProcessing: 'error' as const,
                  error: 'Failed to analyze',
                }
              : p
          )
        );
      }

      isProcessingRef.current = false;

      // Continue processing queue
      setTimeout(processQueue, 100);
    };

    processQueue();
  }, [photos, enableAIProcessing]);

  // Handle file selection (camera capture)
  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setIsCapturing(true);
      setCameraError('');

      try {
        // Read file as base64
        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve, reject) => {
          reader.onload = (event) => {
            const result = event.target?.result as string;
            const base64 = result.split(',')[1];
            resolve(base64);
          };
          reader.onerror = () => reject(new Error('Failed to read file'));
        });
        reader.readAsDataURL(file);

        let imageData = await base64Promise;

        // Compress image
        setIsCompressing(true);
        try {
          const result = await compressImage(imageData, targetSizeKB);
          imageData = result.data;
        } catch (err) {
          logWarning('Image compression failed, using original', {
            componentName: 'BatchCaptureMode',
            metadata: { error: err instanceof Error ? err.message : String(err) },
          });
        }
        setIsCompressing(false);

        // Create thumbnail
        const thumbnail = await createThumbnail(imageData);

        // Create photo record
        const photoId = generatePhotoId();
        const newPhoto: CapturedPhoto = {
          id: photoId,
          imageData,
          thumbnail,
          capturedAt: Date.now(),
          aiProcessing: enableAIProcessing ? 'pending' : 'complete',
        };

        // Add to photos and queue for AI processing
        setPhotos((prev) => [...prev, newPhoto]);

        if (enableAIProcessing) {
          aiProcessingQueueRef.current.push(photoId);
        }

        // Reset file input for next capture
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      } catch (err) {
        logError(err, { componentName: 'BatchCaptureMode', userAction: 'capture' });
        setCameraError('Failed to capture photo. Please try again.');
      } finally {
        setIsCapturing(false);
        setIsCompressing(false);
      }
    },
    [enableAIProcessing, targetSizeKB]
  );

  // Trigger camera/file picker
  const triggerCapture = useCallback(() => {
    if (isCapturing) return;
    fileInputRef.current?.click();
  }, [isCapturing]);

  // Remove a photo from the batch
  const removePhoto = useCallback((photoId: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  }, []);

  // Handle location selection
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

  const handleLocationChange = useCallback(
    (locationId: string) => {
      const property = properties.find((p) => p.id === location.propertyId);
      const loc = property?.locations?.find((l) => l.id === locationId);
      setLocation((prev) => ({
        ...prev,
        locationId,
        locationName: loc?.name,
      }));
    },
    [properties, location.propertyId]
  );

  // Handle batch completion
  const handleComplete = useCallback(() => {
    clearBatchState();
    onComplete(photos, location);
  }, [photos, location, onComplete]);

  // Handle cancel with confirmation
  const handleCancelClick = useCallback(() => {
    if (photos.length > 0) {
      setShowCancelConfirm(true);
    } else {
      clearBatchState();
      onCancel([], location);
    }
  }, [photos.length, location, onCancel]);

  const handleCancelConfirm = useCallback(
    (savePhotos: boolean) => {
      if (savePhotos) {
        // Save captured items before cancelling
        onCancel(photos, location);
      } else {
        clearBatchState();
        onCancel([], location);
      }
    },
    [photos, location, onCancel]
  );

  // Get selected property data
  const selectedProperty = properties.find((p) => p.id === location.propertyId);

  // Count photos in different states
  const pendingCount = photos.filter(
    (p) => p.aiProcessing === 'pending' || p.aiProcessing === 'processing'
  ).length;

  return (
    <div className="flex flex-col h-full min-h-screen bg-gray-900">
      {/* Hidden file input for camera access */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        capture="environment"
        onChange={handleFileSelect}
        className="hidden"
        aria-label="Camera capture input"
      />

      {/* Header with capture count and controls */}
      <header className="flex items-center justify-between px-4 py-3 bg-gray-800 border-b border-gray-700">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleCancelClick}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-white hover:bg-gray-700 rounded-lg transition-colors"
            aria-label="Cancel batch capture"
          >
            <X className="w-6 h-6" />
          </button>
          <div className="text-white">
            <h1 className="font-semibold">Batch Capture</h1>
            <p className="text-sm text-muted-foreground/50" aria-live="polite">
              {photos.length} item{photos.length !== 1 ? 's' : ''} captured
              {pendingCount > 0 && ` (${pendingCount} processing)`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleComplete}
          disabled={photos.length === 0}
          className="min-h-[44px] px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          aria-label={`Complete batch with ${photos.length} items`}
        >
          <Check className="w-5 h-5" />
          <span>Done</span>
        </button>
      </header>

      {/* Location selector bar */}
      <div className="px-4 py-2 bg-gray-800 border-b border-gray-700">
        <button
          type="button"
          onClick={() => setShowLocationPicker(true)}
          className="min-h-[44px] w-full flex items-center gap-2 px-3 py-2 bg-gray-700 rounded-lg text-white hover:bg-gray-600 transition-colors"
          aria-label="Set location for all items"
        >
          <MapPin className="w-5 h-5 text-blue-400" />
          <span className="flex-1 text-left text-sm">
            {location.propertyName
              ? location.locationName
                ? `${location.propertyName} → ${location.locationName}`
                : location.propertyName
              : 'Set location for all items...'}
          </span>
        </button>
      </div>

      {/* Camera viewfinder / capture area */}
      <div className="flex-1 relative bg-black flex items-center justify-center">
        {cameraError ? (
          <div className="text-center px-6" role="alert">
            <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-white mb-2">Camera Error</h2>
            <p className="text-muted-foreground/50 mb-4">{cameraError}</p>
            <p className="text-muted-foreground text-sm mb-6">
              You can still use the file picker to select photos from your gallery.
            </p>
            <button
              type="button"
              onClick={triggerCapture}
              className="min-h-[44px] px-6 py-3 bg-primary text-white rounded-lg font-medium hover:bg-primary/90 transition-colors"
            >
              Select from Gallery
            </button>
          </div>
        ) : !cameraReady ? (
          <div className="text-center">
            <Loader2 className="w-8 h-8 text-blue-400 animate-spin mx-auto mb-2" />
            <p className="text-muted-foreground/50">Initializing camera...</p>
          </div>
        ) : (
          <div className="text-center px-6">
            <div className="w-32 h-32 rounded-full border-4 border-white/20 flex items-center justify-center mb-4 mx-auto">
              {isCapturing || isCompressing ? (
                <Loader2 className="w-12 h-12 text-white animate-spin" />
              ) : (
                <Camera className="w-12 h-12 text-white/60" />
              )}
            </div>
            <p className="text-muted-foreground/50 mb-2">
              {isCompressing ? 'Optimizing...' : isCapturing ? 'Processing...' : 'Tap to capture'}
            </p>
            <p className="text-muted-foreground text-sm">Take photos rapidly, one after another</p>
          </div>
        )}

        {/* Floating capture button */}
        <button
          type="button"
          onClick={triggerCapture}
          disabled={isCapturing || isCompressing}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 w-20 h-20 rounded-full bg-background shadow-lg flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-transform"
          aria-label="Capture photo"
        >
          {isCapturing || isCompressing ? (
            <Loader2 className="w-8 h-8 text-foreground animate-spin" />
          ) : (
            <Camera className="w-8 h-8 text-foreground" />
          )}
        </button>
      </div>

      {/* Thumbnail strip */}
      {photos.length > 0 && (
        <div
          className="bg-gray-800 border-t border-gray-700 p-3"
          role="region"
          aria-label={`Captured photos: ${photos.length} items`}
        >
          <div className="flex gap-2 overflow-x-auto pb-1 scroll-smooth">
            {photos.map((photo, index) => (
              <div key={photo.id} className="relative flex-shrink-0 group">
                <button
                  type="button"
                  className="w-16 h-16 rounded-lg overflow-hidden border-2 border-gray-600 focus:border-ring focus:outline-none transition-colors"
                  aria-label={`Photo ${index + 1}${photo.aiResult?.name ? `: ${photo.aiResult.name}` : ''}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`data:image/jpeg;base64,${photo.thumbnail}`}
                    alt={`Captured item ${index + 1}`}
                    className="w-full h-full object-cover"
                  />

                  {/* AI processing indicator */}
                  {photo.aiProcessing === 'processing' && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                      <Loader2 className="w-5 h-5 text-white animate-spin" />
                    </div>
                  )}
                  {photo.aiProcessing === 'error' && (
                    <div className="absolute inset-0 bg-red-500/50 flex items-center justify-center">
                      <AlertTriangle className="w-5 h-5 text-white" />
                    </div>
                  )}
                  {photo.aiProcessing === 'complete' && photo.aiResult && (
                    <div className="absolute bottom-0 left-0 right-0 bg-black/70 px-1 py-0.5">
                      <p className="text-xs text-white truncate">{photo.aiResult.name || 'Item'}</p>
                    </div>
                  )}
                </button>

                {/* Delete button */}
                <button
                  type="button"
                  onClick={() => removePhoto(photo.id)}
                  className="absolute -top-1 -right-1 w-6 h-6 bg-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                  aria-label={`Remove photo ${index + 1}`}
                >
                  <X className="w-4 h-4 text-white" />
                </button>
              </div>
            ))}

            {/* Add more indicator */}
            <button
              type="button"
              onClick={triggerCapture}
              disabled={isCapturing || isCompressing}
              className="w-16 h-16 rounded-lg border-2 border-dashed border-gray-600 flex items-center justify-center text-muted-foreground hover:border-gray-400 hover:text-muted-foreground/50 transition-colors disabled:opacity-50 flex-shrink-0"
              aria-label="Add more photos"
            >
              <ImageIcon className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}

      {/* Location picker modal */}
      {showLocationPicker && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center"
          onClick={() => setShowLocationPicker(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-picker-title"
        >
          <div
            className="bg-background rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[80vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-border">
              <h2 id="location-picker-title" className="text-lg font-semibold text-foreground">
                Set Location for All Items
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                This location will apply to all captured items
              </p>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto">
              {/* Property select */}
              <div>
                <label
                  htmlFor="batch-property"
                  className="block text-sm font-medium text-muted-foreground mb-2"
                >
                  Property
                </label>
                <select
                  id="batch-property"
                  value={location.propertyId || ''}
                  onChange={(e) => handlePropertyChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Select property...</option>
                  {properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Location select (if property selected) */}
              {selectedProperty &&
                selectedProperty.locations &&
                selectedProperty.locations.length > 0 && (
                  <div>
                    <label
                      htmlFor="batch-location"
                      className="block text-sm font-medium text-muted-foreground mb-2"
                    >
                      Room / Area
                    </label>
                    <select
                      id="batch-location"
                      value={location.locationId || ''}
                      onChange={(e) => handleLocationChange(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="">Select location...</option>
                      {selectedProperty.locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
            </div>

            <div className="p-4 border-t border-border flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setLocation({});
                  setShowLocationPicker(false);
                }}
                className="flex-1 min-h-[44px] px-4 py-2 bg-muted text-muted-foreground rounded-lg font-medium hover:bg-muted transition-colors"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setShowLocationPicker(false)}
                className="flex-1 min-h-[44px] px-4 py-2 bg-primary text-white rounded-lg font-medium hover:bg-primary/90 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel confirmation modal */}
      {showCancelConfirm && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={() => setShowCancelConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-confirm-title"
        >
          <div
            className="bg-background rounded-2xl w-full max-w-sm overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center">
              <Trash2 className="w-12 h-12 text-destructive mx-auto mb-4" />
              <h2 id="cancel-confirm-title" className="text-xl font-semibold text-foreground mb-2">
                Cancel Batch Capture?
              </h2>
              <p className="text-muted-foreground">
                You have {photos.length} photo{photos.length !== 1 ? 's' : ''} captured. What would
                you like to do?
              </p>
            </div>

            <div className="p-4 border-t border-border space-y-3">
              <button
                type="button"
                onClick={() => handleCancelConfirm(true)}
                className="w-full min-h-[44px] px-4 py-3 bg-primary text-white rounded-lg font-medium hover:bg-primary/90 transition-colors"
              >
                Save {photos.length} Item{photos.length !== 1 ? 's' : ''} & Exit
              </button>
              <button
                type="button"
                onClick={() => handleCancelConfirm(false)}
                className="w-full min-h-[44px] px-4 py-3 bg-red-100 text-red-700 rounded-lg font-medium hover:bg-red-200 transition-colors"
              >
                Discard All & Exit
              </button>
              <button
                type="button"
                onClick={() => setShowCancelConfirm(false)}
                className="w-full min-h-[44px] px-4 py-3 bg-muted text-muted-foreground rounded-lg font-medium hover:bg-muted transition-colors"
              >
                Continue Capturing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

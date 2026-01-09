'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { BatchCaptureMode, CapturedPhoto, BatchLocation } from '@/components/BatchCaptureMode';
import { BatchItemReview, ReviewableItem } from '@/components/BatchItemReview';
import { Loader2 } from 'lucide-react';

type Property = {
  id: string;
  name: string;
  locations?: Array<{ id: string; name: string }>;
};

type Step = 'capture' | 'review' | 'saving';

/**
 * Batch Item Capture Page
 *
 * B2-001: Batch capture mode - Rapid multi-photo capture
 *
 * Workflow:
 * 1. Capture multiple photos rapidly using BatchCaptureMode
 * 2. Review AI suggestions for all captured items
 * 3. Bulk save all items with shared location
 *
 * Features:
 * - Continuous camera feed between captures
 * - Thumbnail strip of captured photos
 * - AI processing queue for each photo
 * - Default location for entire batch
 * - Capture count during session
 * - Batch cancellation with save option
 * - State preservation on interruption
 */
export default function BatchCapturePage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('capture');
  const [properties, setProperties] = useState<Property[]>([]);
  const [isLoadingProperties, setIsLoadingProperties] = useState(true);

  // Captured data from batch mode
  const [capturedPhotos, setCapturedPhotos] = useState<CapturedPhoto[]>([]);
  const [batchLocation, setBatchLocation] = useState<BatchLocation>({});

  // Review data
  const [reviewItems, setReviewItems] = useState<ReviewableItem[]>([]);

  // Saving state
  const [saveError, setSaveError] = useState('');

  // Pre-fetch properties on mount
  useEffect(() => {
    const fetchProperties = async () => {
      try {
        const response = await fetch('/api/properties');
        if (response.ok) {
          const data = await response.json();
          setProperties(data.data || []);
        }
      } catch (err) {
        console.warn('[BatchCapture] Failed to pre-fetch properties:', err);
      } finally {
        setIsLoadingProperties(false);
      }
    };

    fetchProperties();
  }, []);

  // Convert captured photos to reviewable items
  const photosToReviewItems = useCallback((photos: CapturedPhoto[]): ReviewableItem[] => {
    return photos.map((photo, index) => ({
      name: photo.aiResult?.name || `Item ${index + 1}`,
      category: photo.aiResult?.category,
      estimatedValue: photo.aiResult?.estimatedValue,
      confidence: photo.aiResult?.confidence,
      // Store photo data for item creation
      _photoData: photo.imageData,
      _photoId: photo.id,
    }));
  }, []);

  // Handle batch capture completion
  const handleCaptureComplete = useCallback(
    (photos: CapturedPhoto[], location: BatchLocation) => {
      if (photos.length === 0) {
        router.push('/items');
        return;
      }

      setCapturedPhotos(photos);
      setBatchLocation(location);
      setReviewItems(photosToReviewItems(photos));
      setStep('review');
    },
    [router, photosToReviewItems]
  );

  // Handle batch capture cancel
  const handleCaptureCancel = useCallback(
    (photos: CapturedPhoto[], location: BatchLocation) => {
      if (photos.length === 0) {
        router.push('/items');
        return;
      }

      // Save any captured items before exiting
      setCapturedPhotos(photos);
      setBatchLocation(location);
      setReviewItems(photosToReviewItems(photos));
      setStep('review');
    },
    [router, photosToReviewItems]
  );

  // Handle saving all reviewed items
  const handleSaveItems = useCallback(
    async (items: ReviewableItem[]) => {
      setStep('saving');
      setSaveError('');

      try {
        // Create items one by one (could be optimized with bulk endpoint)
        const createdItems: string[] = [];

        for (const item of items) {
          // Find original photo data
          const originalPhoto = capturedPhotos.find(
            (p) => p.id === (item as ReviewableItem & { _photoId?: string })._photoId
          );

          // Upload image first
          let imageUrl: string | undefined;
          if (originalPhoto) {
            try {
              const uploadResponse = await fetch('/api/upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  data: originalPhoto.imageData,
                  filename: `batch_${originalPhoto.id}.jpg`,
                }),
              });

              if (uploadResponse.ok) {
                const uploadData = await uploadResponse.json();
                imageUrl = uploadData.url;
              }
            } catch (err) {
              console.warn('[BatchCapture] Failed to upload image:', err);
            }
          }

          // Create item
          const response = await fetch('/api/items', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: item.name,
              category: item.category,
              value: item.estimatedValue,
              quantity: item.quantity || 1,
              currentPropertyId: batchLocation.propertyId,
              currentLocationId: batchLocation.locationId,
              images: imageUrl ? [imageUrl] : [],
              state: 'ACTIVE',
            }),
          });

          if (!response.ok) {
            console.warn('[BatchCapture] Failed to create item:', item.name);
            continue;
          }

          const data = await response.json();
          createdItems.push(data.item?.id || data.id);
        }

        // Clear localStorage batch state
        try {
          localStorage.removeItem('possessions_batch_capture_state');
        } catch {
          // Ignore
        }

        // Navigate to items list on success
        router.push('/items');
        router.refresh();
      } catch (err) {
        console.error('[BatchCapture] Save error:', err);
        setSaveError('Failed to save items. Please try again.');
        setStep('review');
      }
    },
    [capturedPhotos, batchLocation, router]
  );

  // Handle cancel from review
  const handleReviewCancel = useCallback(() => {
    router.push('/items');
  }, [router]);

  // Render based on current step
  if (step === 'capture') {
    return (
      <div className="fixed inset-0 z-50 bg-gray-900">
        {isLoadingProperties ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
          </div>
        ) : (
          <BatchCaptureMode
            onComplete={handleCaptureComplete}
            onCancel={handleCaptureCancel}
            properties={properties}
            enableAIProcessing={true}
          />
        )}
      </div>
    );
  }

  if (step === 'saving') {
    return (
      <div className="fixed inset-0 z-50 bg-white flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Saving Items...</h2>
          <p className="text-gray-600">Creating {reviewItems.length} items</p>
        </div>
      </div>
    );
  }

  // Review step
  return (
    <div className="max-w-4xl mx-auto py-6 px-4">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Review Captured Items</h1>
        <p className="text-gray-600 mt-1">
          {reviewItems.length} item{reviewItems.length !== 1 ? 's' : ''} ready to save
          {batchLocation.propertyName && (
            <span className="text-blue-600">
              {' '}
              to {batchLocation.propertyName}
              {batchLocation.locationName && ` → ${batchLocation.locationName}`}
            </span>
          )}
        </p>
      </div>

      {saveError && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-800 text-sm">{saveError}</p>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm p-6">
        <BatchItemReview
          items={reviewItems}
          onSave={handleSaveItems}
          onCancel={handleReviewCancel}
        />
      </div>
    </div>
  );
}

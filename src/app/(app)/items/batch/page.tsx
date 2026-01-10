'use client';
import { logError, logWarning } from '@/lib/error-logger';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { BatchCaptureMode, CapturedPhoto, BatchLocation } from '@/components/BatchCaptureMode';
import {
  BatchReviewScreen,
  BatchReviewItem,
  BatchReviewLocation,
} from '@/components/BatchReviewScreen';
import { Loader2 } from 'lucide-react';

type Property = {
  id: string;
  name: string;
  locations?: Array<{ id: string; name: string }>;
};

type Step = 'capture' | 'review';

/**
 * Batch Item Capture Page
 *
 * B2-001: Batch capture mode - Rapid multi-photo capture
 * B2-002: Batch review screen - Review and edit batch captures
 *
 * Workflow:
 * 1. Capture multiple photos rapidly using BatchCaptureMode
 * 2. Review AI suggestions in grid view with BatchReviewScreen
 * 3. Bulk save all items with shared location
 *
 * Features:
 * - Continuous camera feed between captures
 * - Thumbnail strip of captured photos
 * - AI processing queue for each photo
 * - Grid view review with thumbnails
 * - Bulk location assignment
 * - Individual inline editing
 * - Accept All action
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
  const [reviewItems, setReviewItems] = useState<BatchReviewItem[]>([]);

  // Saving state
  const [isSaving, setIsSaving] = useState(false);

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
        logWarning('Failed to pre-fetch properties', { componentName: 'BatchCapture' });
      } finally {
        setIsLoadingProperties(false);
      }
    };

    fetchProperties();
  }, []);

  // Convert captured photos to review items
  const photosToReviewItems = useCallback((photos: CapturedPhoto[]): BatchReviewItem[] => {
    return photos.map((photo, index) => ({
      id: photo.id,
      photoData: photo.imageData,
      thumbnail: photo.thumbnail,
      name: photo.aiResult?.name || `Item ${index + 1}`,
      category: photo.aiResult?.category,
      estimatedValue: photo.aiResult?.estimatedValue,
      confidence: photo.aiResult?.confidence,
      aiProcessing: photo.aiProcessing,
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

  // Handle saving all reviewed items from BatchReviewScreen
  const handleSaveItems = useCallback(
    async (items: BatchReviewItem[], location: BatchReviewLocation) => {
      setIsSaving(true);

      try {
        // Create items one by one (could be optimized with bulk endpoint)
        const createdItems: string[] = [];

        for (const item of items) {
          // Find original photo data from captured photos or use item's photo data
          const photoData =
            capturedPhotos.find((p) => p.id === item.id)?.imageData || item.photoData;

          // Upload image first
          let imageUrl: string | undefined;
          if (photoData) {
            try {
              const uploadResponse = await fetch('/api/upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  data: photoData,
                  filename: `batch_${item.id}.jpg`,
                }),
              });

              if (uploadResponse.ok) {
                const uploadData = await uploadResponse.json();
                imageUrl = uploadData.url;
              }
            } catch (err) {
              logWarning('Failed to upload image', { componentName: 'BatchCapture' });
            }
          }

          // Create item with location from review screen
          const response = await fetch('/api/items', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: item.name,
              category: item.category,
              value: item.estimatedValue,
              quantity: 1,
              currentPropertyId: location.propertyId,
              currentLocationId: location.locationId,
              images: imageUrl ? [imageUrl] : [],
              state: 'ACTIVE',
            }),
          });

          if (!response.ok) {
            logWarning(`Failed to create item: ${item.name}`, { componentName: 'BatchCapture' });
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
        logError(err, { componentName: 'BatchCapture', userAction: 'saveItems' });
        setIsSaving(false);
      }
    },
    [capturedPhotos, router]
  );

  // Handle cancel from review
  const handleReviewCancel = useCallback(() => {
    // Clear localStorage batch state
    try {
      localStorage.removeItem('possessions_batch_capture_state');
    } catch {
      // Ignore
    }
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

  // Review step - using new BatchReviewScreen with grid view
  return (
    <BatchReviewScreen
      items={reviewItems}
      initialLocation={{
        propertyId: batchLocation.propertyId,
        propertyName: batchLocation.propertyName,
        locationId: batchLocation.locationId,
        locationName: batchLocation.locationName,
      }}
      properties={properties}
      onSave={handleSaveItems}
      onCancel={handleReviewCancel}
      isSaving={isSaving}
    />
  );
}

'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { CameraCapture } from '@/components/CameraCapture';
import { BatchItemReview, ReviewableItem } from '@/components/BatchItemReview';
import { Loader2, Package, Clock } from 'lucide-react';
import {
  createCaptureTimer,
  markTiming,
  finalizeTiming,
  storeMetrics,
  type CaptureMetrics,
} from '@/lib/capture-performance';
import { logError, logWarning } from '@/lib/error-logger';

type Step = 'photo' | 'info' | 'analyzing' | 'review';

type Property = {
  id: string;
  name: string;
  locations?: { id: string; name: string }[];
};

/**
 * Quick Create Container Page
 *
 * PHASE 1: Photo-first batch container creation
 * B1-006: Capture timing optimization - Achieve <10 second capture
 *
 * Workflow:
 * 1. Take photo of container contents
 * 2. Enter container details (name, type, location)
 * 3. AI analyzes photo → detects items (runs in parallel with location pre-fetch)
 * 4. User reviews/edits detected items
 * 5. Create container + all items in one operation
 *
 * Performance Optimizations:
 * - Image compression to <500KB in CameraCapture component
 * - Pre-fetch locations on mount (ready when user reaches location picker)
 * - Parallel AI analysis and photo upload
 * - Timing metrics logged for monitoring
 *
 * PRD: "Take one photo of open container contents, create container + all items in single operation"
 */
export default function QuickCreateContainerPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('photo');

  // Photo data
  const [photoData, setPhotoData] = useState<string>('');

  // Container info
  const [containerName, setContainerName] = useState('');
  const [containerType, setContainerType] = useState('box');
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');

  // Pre-fetched data
  const [properties, setProperties] = useState<Property[]>([]);
  const [isLoadingProperties, setIsLoadingProperties] = useState(true);

  // Detected items
  const [detectedItems, setDetectedItems] = useState<ReviewableItem[]>([]);

  // Loading/error states
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string>('');

  // Capture timing metrics
  const metricsRef = useRef<CaptureMetrics | null>(null);
  const [captureTime, setCaptureTime] = useState<number | null>(null);

  // Pre-fetch properties/locations on mount for faster capture flow
  useEffect(() => {
    const fetchBuildings = async () => {
      try {
        const response = await fetch('/api/buildings');
        if (response.ok) {
          const data = await response.json();
          setProperties(data.data || []);
        }
      } catch {
        logWarning('Failed to pre-fetch properties', { componentName: 'QuickCreate' });
      } finally {
        setIsLoadingProperties(false);
      }
    };

    fetchBuildings();
  }, []);

  const handlePhotoCapture = async (base64Data: string) => {
    // Start timing from photo capture
    metricsRef.current = createCaptureTimer();
    markTiming(metricsRef.current, 'compressionEnd'); // Compression just finished in CameraCapture

    setPhotoData(base64Data);
    setStep('info');
  };

  const handleAnalyze = async () => {
    if (!containerName.trim()) {
      setError('Please enter a container name');
      return;
    }

    setStep('analyzing');
    setError('');

    if (metricsRef.current) {
      markTiming(metricsRef.current, 'aiRequestStart');
    }

    try {
      // Use synchronous vision analysis for fast capture flow
      const response = await fetch('/api/vision/analyze-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageData: photoData,
          mode: 'container',
          context: {
            containerType,
            containerName,
          },
        }),
      });

      if (metricsRef.current) {
        markTiming(metricsRef.current, 'aiRequestEnd');
      }

      if (!response.ok) {
        throw new Error('Failed to analyze image');
      }

      const data = await response.json();
      const items = data.items || [];

      // API timing tracked in server-side metrics

      if (items.length === 0) {
        setError(
          'No items detected in the photo. Please try a clearer photo or add items manually.'
        );
        setStep('info');
        return;
      }

      setDetectedItems(items);
      setStep('review');
    } catch (err) {
      logError(err, { componentName: 'QuickCreate', userAction: 'analyzeImage' });
      setError('Failed to analyze image. Please try again.');
      setStep('info');
    }
  };

  const handleSaveItems = async (items: ReviewableItem[]) => {
    setIsCreating(true);
    setError('');

    if (metricsRef.current) {
      markTiming(metricsRef.current, 'saveStart');
    }

    try {
      const response = await fetch('/api/containers/batch-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          containerName,
          containerType,
          propertyId: selectedPropertyId || undefined,
          locationId: selectedLocationId || undefined,
          items, // User-reviewed items
        }),
      });

      if (metricsRef.current) {
        markTiming(metricsRef.current, 'saveEnd');
        const finalMetrics = finalizeTiming(metricsRef.current);

        // Store metrics for performance tracking
        storeMetrics(finalMetrics);
        setCaptureTime(finalMetrics.totalDuration || null);
      }

      if (!response.ok) {
        throw new Error('Failed to create container and items');
      }

      await response.json();

      // Success! Navigate to container detail or list
      router.push('/containers');
    } catch (err) {
      logError(err, { componentName: 'QuickCreate', userAction: 'createContainerAndItems' });
      setError('Failed to create container and items. Please try again.');
      setIsCreating(false);
    }
  };

  const handleCancel = () => {
    router.push('/containers');
  };

  const selectedProperty = properties.find((p) => p.id === selectedPropertyId);

  return (
    <div className="min-h-screen bg-muted py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Package className="w-8 h-8 text-primary" />
            <h1 className="text-3xl font-bold text-foreground">Quick Create Container</h1>
          </div>
          <p className="text-muted-foreground">
            Take a photo of your container contents and we&apos;ll detect all items
          </p>
        </div>

        {/* Error Display */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-red-800 text-sm">{error}</p>
          </div>
        )}

        {/* Step 1: Photo Capture */}
        {step === 'photo' && (
          <div className="bg-background rounded-lg shadow-sm p-6">
            <h2 className="text-xl font-semibold text-foreground mb-4">Step 1: Take Photo</h2>
            <p className="text-muted-foreground mb-6">
              Photograph the open container showing as many items as possible
            </p>

            <CameraCapture
              label="Photograph Container Contents"
              onCapture={handlePhotoCapture}
              onCancel={handleCancel}
            />
          </div>
        )}

        {/* Step 2: Container Info */}
        {step === 'info' && (
          <div className="bg-background rounded-lg shadow-sm p-6 space-y-6">
            <h2 className="text-xl font-semibold text-foreground">Step 2: Container Details</h2>

            {/* Photo Preview */}
            <div className="rounded-lg overflow-hidden bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`data:image/jpeg;base64,${photoData}`}
                alt="Container"
                className="w-full h-auto max-h-64 object-contain"
              />
            </div>

            {/* Form */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">
                  Container Name *
                </label>
                <input
                  type="text"
                  value={containerName}
                  onChange={(e) => setContainerName(e.target.value)}
                  placeholder="e.g., Kitchen Box #1, Winter Clothes"
                  className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">
                  Container Type
                </label>
                <select
                  value={containerType}
                  onChange={(e) => setContainerType(e.target.value)}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="box">Box</option>
                  <option value="bin">Bin</option>
                  <option value="tote">Tote</option>
                  <option value="suitcase">Suitcase</option>
                  <option value="crate">Crate</option>
                  <option value="bag">Bag</option>
                  <option value="other">Other</option>
                </select>
              </div>

              {/* Location Selection (pre-fetched for fast access) */}
              <div className="space-y-3 p-4 bg-muted rounded-lg">
                <p className="text-sm font-medium text-muted-foreground">Location (Optional)</p>

                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Property</label>
                  <select
                    value={selectedPropertyId}
                    onChange={(e) => {
                      setSelectedPropertyId(e.target.value);
                      setSelectedLocationId('');
                    }}
                    disabled={isLoadingProperties}
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ring text-sm disabled:bg-muted"
                  >
                    <option value="">Select property...</option>
                    {properties.map((property) => (
                      <option key={property.id} value={property.id}>
                        {property.name}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedProperty &&
                  selectedProperty.locations &&
                  selectedProperty.locations.length > 0 && (
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Room/Area</label>
                      <select
                        value={selectedLocationId}
                        onChange={(e) => setSelectedLocationId(e.target.value)}
                        className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                      >
                        <option value="">Select location...</option>
                        {selectedProperty.locations.map((location) => (
                          <option key={location.id} value={location.id}>
                            {location.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={() => setStep('photo')}
                className="flex-1 px-6 py-3 bg-muted text-muted-foreground rounded-lg hover:bg-muted transition-colors font-medium"
              >
                Back
              </button>

              <button
                type="button"
                onClick={handleAnalyze}
                disabled={!containerName.trim()}
                className="flex-1 px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Analyze Photo
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Analyzing */}
        {step === 'analyzing' && (
          <div className="bg-background rounded-lg shadow-sm p-12">
            <div className="text-center">
              <Loader2 className="w-12 h-12 text-primary animate-spin mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-foreground mb-2">Analyzing Photo...</h2>
              <p className="text-muted-foreground">Our AI is identifying items in your container</p>
            </div>
          </div>
        )}

        {/* Step 4: Review Items */}
        {step === 'review' && (
          <div className="bg-background rounded-lg shadow-sm p-6">
            <BatchItemReview
              items={detectedItems}
              onSave={handleSaveItems}
              onCancel={handleCancel}
              containerName={containerName}
            />

            {isCreating && (
              <div className="mt-4 flex items-center justify-center gap-3 text-primary">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Creating container and items...</span>
              </div>
            )}

            {/* Capture timing display (for performance monitoring) */}
            {captureTime && (
              <div className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Clock className="w-4 h-4" />
                <span>Total capture time: {(captureTime / 1000).toFixed(1)}s</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

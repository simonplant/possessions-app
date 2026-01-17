'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Upload, X, AlertCircle, ScanBarcode } from 'lucide-react';
import { BarcodeScanner, type BarcodeScanResult } from '@/components/BarcodeScanner';
import { VoiceCaptureButton } from '@/components/VoiceCaptureButton';
import { VoiceConfirmationDialog } from '@/components/VoiceConfirmationDialog';
import { parseVoiceInput, findMatchingLocation, type ParsedVoiceInput } from '@/lib/voice-input-parser';
import type { ProductInfo } from '@/services/barcode';
import type { SpeechRecognitionErrorType } from '@/hooks/useSpeechRecognition';
import {
  getActiveSession,
  markStepStart,
  markStepComplete,
  logDropOff,
  markOnboardingCompleted,
} from '@/lib/onboarding-performance';

type Property = {
  id: string;
  name: string;
  type: string;
  locations?: { id: string; name: string }[];
};

type Container = {
  id: string;
  name: string;
  currentPropertyId?: string;
  currentLocationId?: string;
};

function NewItemPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Pre-filled name from search (WF-016)
  const prefilledName = searchParams.get('name') || '';
  // Return URL after save (WF-016)
  const returnTo = searchParams.get('returnTo') || '';

  const [loading, setLoading] = useState(false);
  const [isOnboarding, setIsOnboarding] = useState(false);

  // ONBOARD-001: Track item creation step
  useEffect(() => {
    const session = getActiveSession();
    if (session) {
      setIsOnboarding(true);
      markStepStart('item_started');
    }

    // Track if user navigates away during onboarding
    const handleBeforeUnload = () => {
      if (getActiveSession()) {
        logDropOff('item_abandoned');
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);
  const [error, setError] = useState('');
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const [properties, setProperties] = useState<Property[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [selectedProperty, setSelectedProperty] = useState('');
  const [selectedContainer, setSelectedContainer] = useState('');

  // Barcode scanner state
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [scannedProduct, setScannedProduct] = useState<ProductInfo | null>(null);

  // Voice capture state (CAP-003)
  const [showVoiceConfirmation, setShowVoiceConfirmation] = useState(false);
  const [parsedVoiceInput, setParsedVoiceInput] = useState<ParsedVoiceInput | null>(null);
  const [voiceMatchedLocation, setVoiceMatchedLocation] = useState<{ id: string; name: string } | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Form refs for pre-filling from barcode scan
  const nameRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLInputElement>(null);
  const subCategoryRef = useRef<HTMLInputElement>(null);
  const valueRef = useRef<HTMLInputElement>(null);

  // Load properties and containers on mount
  useEffect(() => {
    Promise.all([
      fetch('/api/buildings').then((r) => r.json()),
      fetch('/api/containers').then((r) => r.json()),
    ])
      .then(([propsData, containersData]) => {
        setProperties(propsData.data || propsData || []);
        setContainers(containersData.data || containersData || []);
      })
      .catch((err) => {
        logError(err, { route: '/items/new', userAction: 'loadBuildingsContainers' });
      });
  }, []);

  // Trigger AI vision recognition fallback
  const triggerAIRecognition = async () => {
    // Open file picker for user to select an image
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';

    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      setUploading(true);
      try {
        // Upload the image first
        const formData = new FormData();
        formData.append('file', file);

        const uploadResponse = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        if (!uploadResponse.ok) {
          throw new Error('Failed to upload image');
        }

        const { url } = await uploadResponse.json();
        setUploadedImages((prev) => [...prev, url]);

        // Trigger AI vision analysis
        const visionResponse = await fetch('/api/vision/analyze-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageUrl: url }),
        });

        if (visionResponse.ok) {
          const visionData = await visionResponse.json();
          if (visionData.data?.name && nameRef.current) {
            nameRef.current.value = visionData.data.name;
          }
          if (visionData.data?.category && categoryRef.current) {
            categoryRef.current.value = visionData.data.category;
          }
          if (visionData.data?.estimatedValue && valueRef.current) {
            valueRef.current.value = visionData.data.estimatedValue.toFixed(2);
          }
        }
      } catch (err) {
        logError(err, { route: '/items/new', userAction: 'aiRecognition' });
        setError(err instanceof Error ? err.message : 'AI recognition failed');
      } finally {
        setUploading(false);
      }
    };

    input.click();
  };

  // Handle barcode scan result
  const handleBarcodeScan = async (result: BarcodeScanResult) => {
    setShowBarcodeScanner(false);

    // If AI fallback was requested, trigger AI recognition flow
    if (result.useAIFallback) {
      triggerAIRecognition();
      return;
    }

    if (result.product) {
      const product = result.product;
      setScannedProduct(product);

      // Pre-fill form fields from product data
      if (nameRef.current && product.name) {
        nameRef.current.value = product.brand
          ? `${product.brand} ${product.name}`
          : product.name;
      }
      if (categoryRef.current && product.category) {
        categoryRef.current.value = product.category;
      }
      if (subCategoryRef.current && product.subCategory) {
        subCategoryRef.current.value = product.subCategory;
      }
      if (valueRef.current && product.estimatedValue) {
        valueRef.current.value = product.estimatedValue.toFixed(2);
      }

      // Add product image to uploaded images if available
      if (product.imageUrl) {
        setUploadedImages((prev) => {
          // Avoid duplicates
          if (prev.includes(product.imageUrl!)) return prev;
          return [...prev, product.imageUrl!];
        });
      }
    }
  };

  // Get all available locations from all properties (CAP-003)
  const allLocations = properties.flatMap((property) =>
    (property.locations || []).map((loc) => ({
      id: loc.id,
      name: loc.name,
      propertyId: property.id,
      propertyName: property.name,
    }))
  );

  // Handle voice capture result (CAP-003)
  const handleVoiceCapture = useCallback(
    (transcript: string) => {
      setVoiceError(null);
      const parsed = parseVoiceInput(transcript);
      setParsedVoiceInput(parsed);

      // Try to match location
      if (parsed.hasLocation && parsed.locationName) {
        const matchedLoc = findMatchingLocation(parsed.locationName, allLocations);
        setVoiceMatchedLocation(matchedLoc);
      } else {
        setVoiceMatchedLocation(null);
      }

      setShowVoiceConfirmation(true);
    },
    [allLocations]
  );

  // Handle voice capture error (CAP-003)
  const handleVoiceError = useCallback(
    (errorType: SpeechRecognitionErrorType, message: string) => {
      logError(new Error(message), {
        route: '/items/new',
        userAction: 'voiceCapture',
        metadata: { errorType },
      });
      setVoiceError(message);
    },
    []
  );

  // Handle voice confirmation (CAP-003)
  const handleVoiceConfirm = useCallback(
    (itemName: string, locationId: string | null) => {
      // Pre-fill form with voice input
      if (nameRef.current) {
        nameRef.current.value = itemName;
      }

      // Set location if matched
      if (locationId) {
        const matchedLocation = allLocations.find((loc) => loc.id === locationId);
        if (matchedLocation) {
          setSelectedProperty(matchedLocation.propertyId);
          // Need to wait for the location select to populate
          setTimeout(() => {
            const locationSelect = document.getElementById('locationId') as HTMLSelectElement;
            if (locationSelect) {
              locationSelect.value = locationId;
            }
          }, 100);
        }
      }

      setShowVoiceConfirmation(false);
      setParsedVoiceInput(null);
      setVoiceMatchedLocation(null);
    },
    [allLocations]
  );

  // Handle voice cancel (CAP-003)
  const handleVoiceCancel = useCallback(() => {
    setShowVoiceConfirmation(false);
    setParsedVoiceInput(null);
    setVoiceMatchedLocation(null);
  }, []);

  // Handle edit manually from voice dialog (CAP-003)
  const handleVoiceEditManually = useCallback(() => {
    // Pre-fill the name field with parsed item name
    if (parsedVoiceInput && nameRef.current) {
      nameRef.current.value = parsedVoiceInput.itemName;
    }
    setShowVoiceConfirmation(false);
    setParsedVoiceInput(null);
    setVoiceMatchedLocation(null);
  }, [parsedVoiceInput]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setError('');

    try {
      const uploadPromises = Array.from(files).map(async (file) => {
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Failed to upload image');
        }

        const data = await response.json();
        return data.url;
      });

      const urls = await Promise.all(uploadPromises);
      setUploadedImages((prev) => [...prev, ...urls]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setUploading(false);
    }
  };

  const removeImage = (url: string) => {
    setUploadedImages((prev) => prev.filter((img) => img !== url));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const data = {
      name: formData.get('name'),
      description: formData.get('description'),
      category: formData.get('category'),
      subCategory: formData.get('subCategory'),
      quantity: formData.get('quantity'),
      value: formData.get('value'),
      state: formData.get('state'),
      currentPropertyId: formData.get('propertyId') || null,
      currentLocationId: formData.get('locationId') || null,
      currentContainerId: formData.get('containerId') || null,
      customLocation: formData.get('customLocation'),
      notes: formData.get('notes'),
      images: uploadedImages,
    };

    try {
      const response = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create item');
      }

      const result = await response.json();
      const newItemId = result.data?.id;

      // ONBOARD-001: Mark first item saved (completes onboarding)
      if (isOnboarding) {
        markStepComplete('item_started');
        markStepStart('item_saved');
        markStepComplete('item_saved');
        markOnboardingCompleted();
      }

      // WF-016: Return to search with query to show newly created item
      if (returnTo === 'search' && newItemId) {
        router.push(`/search?highlight=${newItemId}`);
      } else if (returnTo === 'search') {
        router.push('/search');
      } else {
        router.push('/items');
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setLoading(false);
    }
  };

  const selectedPropertyData = properties.find((p) => p.id === selectedProperty);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Barcode Scanner Modal */}
      {showBarcodeScanner && (
        <BarcodeScanner
          onScan={handleBarcodeScan}
          onClose={() => setShowBarcodeScanner(false)}
          autoLookup={true}
          autoClose={true}
        />
      )}

      {/* Voice Confirmation Dialog (CAP-003) */}
      <VoiceConfirmationDialog
        open={showVoiceConfirmation}
        onOpenChange={setShowVoiceConfirmation}
        parsedInput={parsedVoiceInput}
        availableLocations={allLocations}
        matchedLocation={voiceMatchedLocation}
        onConfirm={handleVoiceConfirm}
        onCancel={handleVoiceCancel}
        onEditManually={handleVoiceEditManually}
      />

      <Button variant="ghost" size="sm" asChild>
        <Link href="/items" className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back to items
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>Add New Item</CardTitle>
        </CardHeader>
        <CardContent>
          {error && (
            <div
              className="mb-6 bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-lg flex items-start gap-3"
              role="alert"
              aria-live="assertive"
            >
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Name */}
            <div className="space-y-2">
              <Label htmlFor="name">Name *</Label>
              <Input
                ref={nameRef}
                type="text"
                name="name"
                id="name"
                required
                defaultValue={prefilledName}
                placeholder="e.g., Living Room Couch"
              />
              {prefilledName && !scannedProduct && (
                <p className="text-xs text-muted-foreground">
                  Pre-filled from search
                </p>
              )}
              {scannedProduct && (
                <p className="text-xs text-muted-foreground">
                  Pre-filled from barcode scan ({scannedProduct.source})
                </p>
              )}
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <textarea
                name="description"
                id="description"
                rows={3}
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                placeholder="Add details about this item..."
              />
            </div>

            {/* Images & Barcode Scanner */}
            <div className="space-y-2">
              <Label>Images</Label>
              <div className="mb-4 flex flex-wrap gap-2">
                <label className="cursor-pointer">
                  <Button type="button" variant="outline" asChild disabled={uploading}>
                    <span>
                      <Upload className="h-4 w-4 mr-2" />
                      {uploading ? 'Uploading...' : 'Upload Images'}
                    </span>
                  </Button>
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,image/heic"
                    multiple
                    onChange={handleImageUpload}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowBarcodeScanner(true)}
                >
                  <ScanBarcode className="h-4 w-4 mr-2" />
                  Scan Barcode
                </Button>
                <VoiceCaptureButton
                  onCapture={handleVoiceCapture}
                  onError={handleVoiceError}
                  size="default"
                  showTranscript={true}
                />
              </div>
              <p className="text-sm text-muted-foreground">
                JPEG, PNG, WebP, or HEIC. Max 10MB per image. Scan a barcode or use voice: &ldquo;Add toaster to kitchen&rdquo;.
              </p>
              {/* Voice error message (CAP-003) */}
              {voiceError && (
                <div className="text-sm text-destructive flex items-center gap-2" role="alert">
                  <AlertCircle className="h-4 w-4" />
                  {voiceError}
                </div>
              )}

              {uploadedImages.length > 0 && (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {uploadedImages.map((url, index) => (
                    <div key={url} className="relative group">
                      <Image
                        src={url}
                        alt={`Upload ${index + 1}`}
                        width={200}
                        height={200}
                        className="w-full h-40 object-cover rounded-lg border"
                      />
                      <button
                        type="button"
                        onClick={() => removeImage(url)}
                        aria-label={`Remove image ${index + 1}`}
                        className="absolute top-2 right-2 bg-destructive text-destructive-foreground rounded-full p-1 min-h-[44px] min-w-[44px] flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Category & Sub-category */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Input
                  ref={categoryRef}
                  type="text"
                  name="category"
                  id="category"
                  placeholder="e.g., Furniture"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="subCategory">Sub-category</Label>
                <Input
                  ref={subCategoryRef}
                  type="text"
                  name="subCategory"
                  id="subCategory"
                  placeholder="e.g., Seating"
                />
              </div>
            </div>

            {/* Quantity & Value */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="quantity">Quantity</Label>
                <Input type="number" name="quantity" id="quantity" min="1" defaultValue="1" />
              </div>

              <div className="space-y-2">
                <Label htmlFor="value">Value ($)</Label>
                <Input
                  ref={valueRef}
                  type="number"
                  name="value"
                  id="value"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                />
              </div>
            </div>

            {/* State */}
            <div className="space-y-2">
              <Label htmlFor="state">State</Label>
              <select
                name="state"
                id="state"
                defaultValue="ACTIVE"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <option value="ACTIVE">Active</option>
                <option value="STORED">Stored</option>
                <option value="PACKED">Packed</option>
                <option value="IN_TRANSIT">In Transit</option>
                <option value="LOANED">Loaned</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
            </div>

            {/* Location Assignment */}
            <div className="space-y-4">
              <Label>Location</Label>

              {/* Property & Location */}
              <div className="p-4 bg-primary/5 rounded-lg border-l-4 border-primary">
                <p className="text-xs font-medium text-muted-foreground mb-3">Property Location</p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="propertyId">Property</Label>
                    <select
                      name="propertyId"
                      id="propertyId"
                      value={selectedProperty}
                      onChange={(e) => setSelectedProperty(e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      <option value="">None</option>
                      {properties.map((property) => (
                        <option key={property.id} value={property.id}>
                          {property.name} ({property.type})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="locationId">Location</Label>
                    <select
                      name="locationId"
                      id="locationId"
                      disabled={!selectedProperty}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
                    >
                      <option value="">None</option>
                      {selectedPropertyData?.locations?.map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Container */}
              <div className="p-4 bg-purple-500/5 rounded-lg border-l-4 border-purple-500">
                <p className="text-xs font-medium text-muted-foreground mb-3">Container</p>
                <div className="space-y-2">
                  <Label htmlFor="containerId">Container</Label>
                  <select
                    name="containerId"
                    id="containerId"
                    value={selectedContainer}
                    onChange={(e) => setSelectedContainer(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <option value="">None</option>
                    {containers.map((container) => (
                      <option key={container.id} value={container.id}>
                        {container.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Custom Location */}
              <div className="space-y-2">
                <Label htmlFor="customLocation">Custom Location (Optional)</Label>
                <Input
                  type="text"
                  name="customLocation"
                  id="customLocation"
                  placeholder="e.g., Top shelf, Back corner"
                />
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <textarea
                name="notes"
                id="notes"
                rows={3}
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                placeholder="Additional notes..."
              />
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" asChild>
                <Link href={returnTo === 'search' ? '/search' : '/items'}>Cancel</Link>
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Creating...' : 'Create Item'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function NewItemPage() {
  return (
    <Suspense fallback={<div className="max-w-2xl mx-auto space-y-6"><Card><CardContent className="py-8 text-center text-muted-foreground">Loading...</CardContent></Card></div>}>
      <NewItemPageContent />
    </Suspense>
  );
}

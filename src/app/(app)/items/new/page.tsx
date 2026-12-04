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
import { ArrowLeft, Upload, X, AlertCircle, Loader2, Wand2, ChevronDown } from 'lucide-react';
import { VoiceCaptureButton } from '@/components/VoiceCaptureButton';
import { VoiceConfirmationDialog } from '@/components/VoiceConfirmationDialog';
import { VoiceInputButton } from '@/components/VoiceInputButton';
import { parseVoiceInput, findMatchingLocation, type ParsedVoiceInput } from '@/lib/voice-input-parser';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import type { SpeechRecognitionErrorType } from '@/hooks/useSpeechRecognition';

type Location = {
  id: string;
  name: string;
  type: string;
  areas?: { id: string; name: string }[];
};

type Container = {
  id: string;
  name: string;
  currentLocationId?: string;
  currentAreaId?: string;
};

function NewItemPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { powerUserMode } = useUserPreferences();

  // Pre-filled name from search (WF-016)
  const prefilledName = searchParams.get('name') || '';
  // Return URL after save (WF-016)
  const returnTo = searchParams.get('returnTo') || '';
  // AI-CAP-001: Manual mode skips auto AI analysis when user explicitly wants empty form
  const isManualMode = searchParams.get('mode') === 'manual';
  // UX-SIMPLE-001: Show advanced fields expanded
  const showAdvanced = searchParams.get('advanced') === 'true';

  const [loading, setLoading] = useState(false);

  // UX-SIMPLE-001: Collapsible "More details" section state
  // Default to expanded for power users or when advanced=true param is set
  const [moreDetailsOpen, setMoreDetailsOpen] = useState(powerUserMode || showAdvanced);

  const [error, setError] = useState('');
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const [locations, setLocations] = useState<Location[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [selectedLocation, setSelectedLocation] = useState('');
  const [selectedContainer, setSelectedContainer] = useState('');

  // Voice capture state (CAP-003)
  const [showVoiceConfirmation, setShowVoiceConfirmation] = useState(false);
  const [parsedVoiceInput, setParsedVoiceInput] = useState<ParsedVoiceInput | null>(null);
  const [voiceMatchedLocation, setVoiceMatchedLocation] = useState<{ id: string; name: string } | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // AI analysis state (AI-CAP-001)
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiFilledFields, setAiFilledFields] = useState<{
    name?: { value: string; confidence: number };
    category?: { value: string; confidence: number };
    value?: { value: number; confidence: number };
  }>({});

  // Form refs for pre-filling
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const categoryRef = useRef<HTMLInputElement>(null);
  const subCategoryRef = useRef<HTMLInputElement>(null);
  const valueRef = useRef<HTMLInputElement>(null);

  // Load locations and containers on mount
  useEffect(() => {
    Promise.all([
      fetch('/api/locations').then((r) => r.json()),
      fetch('/api/containers').then((r) => r.json()),
    ])
      .then(([locationsData, containersData]) => {
        setLocations(locationsData.data || locationsData || []);
        setContainers(containersData.data || containersData || []);
      })
      .catch((err) => {
        logError(err, { route: '/items/new', userAction: 'loadLocationsContainers' });
      });
  }, []);

  // Get all available areas from all locations (CAP-003)
  const allAreas = locations.flatMap((location) =>
    (location.areas || []).map((area) => ({
      id: area.id,
      name: area.name,
      locationId: location.id,
      locationName: location.name,
    }))
  );

  // Handle voice capture result (CAP-003)
  const handleVoiceCapture = useCallback(
    (transcript: string) => {
      setVoiceError(null);
      const parsed = parseVoiceInput(transcript);
      setParsedVoiceInput(parsed);

      // Try to match area
      if (parsed.hasLocation && parsed.locationName) {
        const matchedLoc = findMatchingLocation(parsed.locationName, allAreas);
        setVoiceMatchedLocation(matchedLoc);
      } else {
        setVoiceMatchedLocation(null);
      }

      setShowVoiceConfirmation(true);
    },
    [allAreas]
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
    (itemName: string, areaId: string | null) => {
      // Pre-fill form with voice input
      if (nameRef.current) {
        nameRef.current.value = itemName;
      }

      // Set area if matched
      if (areaId) {
        const matchedArea = allAreas.find((area) => area.id === areaId);
        if (matchedArea) {
          setSelectedLocation(matchedArea.locationId);
          // Need to wait for the area select to populate
          setTimeout(() => {
            const areaSelect = document.getElementById('areaId') as HTMLSelectElement;
            if (areaSelect) {
              areaSelect.value = areaId;
            }
          }, 100);
        }
      }

      setShowVoiceConfirmation(false);
      setParsedVoiceInput(null);
      setVoiceMatchedLocation(null);
    },
    [allAreas]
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

  // AI-CAP-001: Analyze image with Vision API and pre-fill form
  const analyzeImageWithAI = useCallback(async (imageUrl: string) => {
    // Skip if form already has values (don't overwrite user input)
    if (nameRef.current?.value && categoryRef.current?.value) {
      return;
    }

    setIsAnalyzing(true);
    try {
      const visionResponse = await fetch('/api/vision/analyze-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl, mode: 'single' }),
      });

      if (!visionResponse.ok) {
        return; // Silent fail - AI is optional enhancement
      }

      const visionData = await visionResponse.json();
      const detected = Array.isArray(visionData.data) ? visionData.data[0] : visionData.data;

      if (detected) {
        const newAiFields: typeof aiFilledFields = {};

        if (detected.name && nameRef.current && !nameRef.current.value) {
          nameRef.current.value = detected.name;
          newAiFields.name = { value: detected.name, confidence: detected.confidence || 0.7 };
        }
        if (detected.category && categoryRef.current && !categoryRef.current.value) {
          categoryRef.current.value = detected.category;
          newAiFields.category = { value: detected.category, confidence: detected.confidence || 0.6 };
        }
        if (detected.estimatedValue && valueRef.current && !valueRef.current.value) {
          valueRef.current.value = detected.estimatedValue.toFixed(2);
          newAiFields.value = { value: detected.estimatedValue, confidence: 0.5 };
        }

        setAiFilledFields(newAiFields);

      }
    } catch (err) {
      logError(err, { route: '/items/new', userAction: 'autoAIAnalysis' });
      // Silent fail - AI is optional enhancement
    } finally {
      setIsAnalyzing(false);
    }
  }, []);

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

      // AI-CAP-001: Auto-trigger AI analysis on first uploaded image (skip in manual mode)
      if (urls.length > 0 && uploadedImages.length === 0 && !isManualMode) {
        analyzeImageWithAI(urls[0]);
      }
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
      currentLocationId: formData.get('locationId') || null,
      currentAreaId: formData.get('areaId') || null,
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

  const selectedLocationData = locations.find((l) => l.id === selectedLocation);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Voice Confirmation Dialog (CAP-003) */}
      <VoiceConfirmationDialog
        open={showVoiceConfirmation}
        onOpenChange={setShowVoiceConfirmation}
        parsedInput={parsedVoiceInput}
        availableLocations={allAreas}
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
            {/* AI Analysis Status Banner (AI-CAP-001) */}
            {isAnalyzing && (
              <div className="p-3 bg-primary/10 border border-primary/30 rounded-lg">
                <div className="flex items-center gap-3">
                  <Loader2 className="h-5 w-5 text-primary animate-spin" />
                  <div>
                    <p className="text-sm font-medium text-foreground">Analyzing image...</p>
                    <p className="text-xs text-muted-foreground">AI is detecting item details</p>
                  </div>
                </div>
              </div>
            )}

            {/* AI Pre-fill Success Banner (AI-CAP-001) */}
            {Object.keys(aiFilledFields).length > 0 && !isAnalyzing && (
              <div className="p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
                <div className="flex items-center gap-3">
                  <Wand2 className="h-5 w-5 text-green-600 dark:text-green-400" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-foreground">AI filled {Object.keys(aiFilledFields).length} fields</p>
                    <p className="text-xs text-muted-foreground">Review and edit as needed before saving</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setAiFilledFields({});
                      if (nameRef.current) nameRef.current.value = '';
                      if (categoryRef.current) categoryRef.current.value = '';
                      if (valueRef.current) valueRef.current.value = '';
                    }}
                    className="text-xs"
                  >
                    Clear AI fields
                  </Button>
                </div>
              </div>
            )}

            {/* ========================================
                UX-SIMPLE-001: ESSENTIAL FIELDS SECTION
                Default view shows: Name, Photo, Location
                ======================================== */}

            {/* Name */}
            <div className="space-y-2">
              <Label htmlFor="name" className="flex items-center gap-2">
                Name *
                {aiFilledFields.name && (
                  <span className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-normal">
                    <Wand2 className="h-3 w-3" />
                    AI detected
                  </span>
                )}
              </Label>
              <div className="relative">
                <Input
                  ref={nameRef}
                  type="text"
                  name="name"
                  id="name"
                  required
                  defaultValue={prefilledName}
                  placeholder="e.g., Living Room Couch"
                  className={`pr-10 ${aiFilledFields.name ? 'border-green-500/50 focus:border-green-500' : ''}`}
                  onChange={() => {
                    // Clear AI indicator when user edits
                    if (aiFilledFields.name) {
                      setAiFilledFields((prev) => {
                        const { name: _, ...rest } = prev;
                        return rest;
                      });
                    }
                  }}
                />
                <VoiceInputButton
                  onFinalResult={(transcript) => {
                    if (nameRef.current) {
                      // Append to existing value
                      const current = nameRef.current.value;
                      const separator = current && !current.endsWith(' ') ? ' ' : '';
                      nameRef.current.value = current + separator + transcript;
                      // Clear AI indicator when voice adds content
                      if (aiFilledFields.name) {
                        setAiFilledFields((prev) => {
                          const { name: _, ...rest } = prev;
                          return rest;
                        });
                      }
                    }
                  }}
                  onInterimResult={(transcript) => {
                    // Show interim results in the field
                    if (nameRef.current) {
                      const current = nameRef.current.dataset.preVoice || nameRef.current.value;
                      if (!nameRef.current.dataset.preVoice) {
                        nameRef.current.dataset.preVoice = nameRef.current.value;
                      }
                      const separator = current && !current.endsWith(' ') ? ' ' : '';
                      nameRef.current.value = current + separator + transcript;
                    }
                  }}
                  onListeningChange={(listening) => {
                    if (!listening && nameRef.current?.dataset.preVoice) {
                      delete nameRef.current.dataset.preVoice;
                    }
                  }}
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8"
                  aria-label="Voice input for item name"
                />
              </div>
              {prefilledName && !aiFilledFields.name && (
                <p className="text-xs text-muted-foreground">
                  Pre-filled from search
                </p>
              )}
            </div>

            {/* Images */}
            <div className="space-y-2">
              <Label>Images</Label>
              <div className="mb-4 flex flex-wrap gap-2">
                <label className="cursor-pointer">
                  <Button type="button" variant="outline" asChild disabled={uploading || isAnalyzing}>
                    <span>
                      <Upload className="h-4 w-4 mr-2" />
                      {uploading ? 'Uploading...' : isAnalyzing ? 'Analyzing...' : 'Upload Photo'}
                    </span>
                  </Button>
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,image/heic"
                    multiple
                    onChange={handleImageUpload}
                    disabled={uploading || isAnalyzing}
                    className="hidden"
                  />
                </label>
                <VoiceCaptureButton
                  onCapture={handleVoiceCapture}
                  onError={handleVoiceError}
                  size="default"
                  showTranscript={true}
                />
              </div>
              <p className="text-sm text-muted-foreground">
                Upload a photo and AI will detect item details automatically, or use voice: &ldquo;Add toaster to kitchen&rdquo;.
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

            {/* Location Assignment - Part of Essential Fields */}
            <div className="space-y-4">
              <Label>Location</Label>

              {/* Location & Area */}
              <div className="p-4 bg-primary/5 rounded-lg border-l-4 border-primary">
                <p className="text-xs font-medium text-muted-foreground mb-3">Location</p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="locationId">Location</Label>
                    <select
                      name="locationId"
                      id="locationId"
                      value={selectedLocation}
                      onChange={(e) => setSelectedLocation(e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      <option value="">None</option>
                      {locations.map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name} ({location.type})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="areaId">Area</Label>
                    <select
                      name="areaId"
                      id="areaId"
                      disabled={!selectedLocation}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
                    >
                      <option value="">None</option>
                      {selectedLocationData?.areas?.map((area) => (
                        <option key={area.id} value={area.id}>
                          {area.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

            </div>

            {/* ========================================
                UX-SIMPLE-001: MORE DETAILS SECTION
                Collapsible section for advanced fields
                ======================================== */}
            <div className="border rounded-lg">
              <button
                type="button"
                onClick={() => setMoreDetailsOpen(!moreDetailsOpen)}
                className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium hover:bg-accent/50 transition-colors rounded-t-lg"
                aria-expanded={moreDetailsOpen}
              >
                <span>More details</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${moreDetailsOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <div
                className={`overflow-hidden transition-all duration-200 ${moreDetailsOpen ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'}`}
              >
                <div className="px-4 pb-4 pt-2 space-y-6">
                  {/* Description */}
                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <div className="relative">
                      <textarea
                        ref={descriptionRef}
                        name="description"
                        id="description"
                        rows={3}
                        className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 pr-10 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        placeholder="Add details about this item..."
                      />
                      <VoiceInputButton
                        onFinalResult={(transcript) => {
                          if (descriptionRef.current) {
                            const current = descriptionRef.current.value;
                            const separator = current && !current.endsWith(' ') && !current.endsWith('\n') ? ' ' : '';
                            descriptionRef.current.value = current + separator + transcript;
                          }
                        }}
                        onInterimResult={(transcript) => {
                          if (descriptionRef.current) {
                            const current = descriptionRef.current.dataset.preVoice || descriptionRef.current.value;
                            if (!descriptionRef.current.dataset.preVoice) {
                              descriptionRef.current.dataset.preVoice = descriptionRef.current.value;
                            }
                            const separator = current && !current.endsWith(' ') && !current.endsWith('\n') ? ' ' : '';
                            descriptionRef.current.value = current + separator + transcript;
                          }
                        }}
                        onListeningChange={(listening) => {
                          if (!listening && descriptionRef.current?.dataset.preVoice) {
                            delete descriptionRef.current.dataset.preVoice;
                          }
                        }}
                        className="absolute right-1 top-1 h-8 w-8"
                        aria-label="Voice input for description"
                      />
                    </div>
                  </div>

                  {/* Category & Sub-category */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="category" className="flex items-center gap-2">
                        Category
                        {aiFilledFields.category && (
                          <span className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-normal">
                            <Wand2 className="h-3 w-3" />
                            AI detected
                          </span>
                        )}
                      </Label>
                      <Input
                        ref={categoryRef}
                        type="text"
                        name="category"
                        id="category"
                        placeholder="e.g., Furniture"
                        className={aiFilledFields.category ? 'border-green-500/50 focus:border-green-500' : ''}
                        onChange={() => {
                          if (aiFilledFields.category) {
                            setAiFilledFields((prev) => {
                              const { category: _, ...rest } = prev;
                              return rest;
                            });
                          }
                        }}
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
                      <Label htmlFor="value" className="flex items-center gap-2">
                        Value ($)
                        {aiFilledFields.value && (
                          <span className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-normal">
                            <Wand2 className="h-3 w-3" />
                            AI estimated
                          </span>
                        )}
                      </Label>
                      <Input
                        ref={valueRef}
                        type="number"
                        name="value"
                        id="value"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        className={aiFilledFields.value ? 'border-green-500/50 focus:border-green-500' : ''}
                        onChange={() => {
                          if (aiFilledFields.value) {
                            setAiFilledFields((prev) => {
                              const { value: _, ...rest } = prev;
                              return rest;
                            });
                          }
                        }}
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
                </div>
              </div>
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

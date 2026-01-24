'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  MapPin,
  Home,
  ChefHat,
  Bed,
  Bath,
  Car,
  Briefcase,
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  ChevronRight,
  Loader2,
  Sparkles,
  Package,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { compressImage } from '@/lib/capture-performance';
import { logError, logWarning } from '@/lib/error-logger';
import {
  markStepStart,
  markStepComplete,
  markOnboardingCompleted,
} from '@/lib/onboarding-performance';

/**
 * OnboardingWizard - Guided step-by-step onboarding for new users
 *
 * UX-001: Guided onboarding wizard - Walk new users through first building, room, and item
 *
 * Features:
 * - Clear step progress indicator (Step 1 of 5)
 * - State persistence across page refreshes (localStorage)
 * - Mobile-optimized layout
 * - Skip option (but not prominent)
 * - Target: Total wizard time under 3 minutes
 */

type WizardStep = 1 | 2 | 3 | 4 | 5;

interface WizardState {
  step: WizardStep;
  locationId: string | null;
  locationName: string;
  address: string;
  selectedRooms: string[];
  areaIds: Record<string, string>;
  capturedImage: string | null;
  detectedItem: DetectedItem | null;
  itemId: string | null;
}

interface DetectedItem {
  name: string;
  category?: string;
  subCategory?: string;
  estimatedValue?: number;
  condition?: string;
  features?: string[];
  confidence?: number;
}

interface RoomOption {
  name: string;
  type: string;
  icon: React.ReactNode;
  default: boolean;
}

interface OnboardingWizardProps {
  onComplete?: () => void;
  onSkip?: () => void;
}

const WIZARD_STORAGE_KEY = 'onboarding_wizard_state';

const ROOM_OPTIONS: RoomOption[] = [
  { name: 'Living Room', type: 'room', icon: <Home className="h-4 w-4" />, default: true },
  { name: 'Kitchen', type: 'room', icon: <ChefHat className="h-4 w-4" />, default: true },
  { name: 'Bedroom', type: 'room', icon: <Bed className="h-4 w-4" />, default: true },
  { name: 'Bathroom', type: 'room', icon: <Bath className="h-4 w-4" />, default: true },
  { name: 'Garage', type: 'zone', icon: <Car className="h-4 w-4" />, default: false },
  { name: 'Office', type: 'room', icon: <Briefcase className="h-4 w-4" />, default: false },
  { name: 'Basement', type: 'zone', icon: <ArrowDown className="h-4 w-4" />, default: false },
  { name: 'Attic', type: 'zone', icon: <ArrowUp className="h-4 w-4" />, default: false },
];

const STEP_TITLES = [
  'Welcome',
  'Add Your Home',
  'Add Rooms',
  'Capture First Item',
  'You\'re All Set!',
];

const initialState: WizardState = {
  step: 1,
  locationId: null,
  locationName: '',
  address: '',
  selectedRooms: ROOM_OPTIONS.filter((r) => r.default).map((r) => r.name),
  areaIds: {},
  capturedImage: null,
  detectedItem: null,
  itemId: null,
};

export function OnboardingWizard({ onComplete, onSkip }: OnboardingWizardProps) {
  const router = useRouter();
  const [state, setState] = useState<WizardState>(initialState);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load persisted state on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(WIZARD_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as WizardState;
          // Don't restore if we're on the success step
          if (parsed.step < 5) {
            setState(parsed);
          }
        }
      } catch {
        // Ignore parse errors
      }
    }
  }, []);

  // Persist state changes
  useEffect(() => {
    if (typeof window !== 'undefined' && state.step < 5) {
      try {
        localStorage.setItem(WIZARD_STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignore storage errors
      }
    }
  }, [state]);

  // Clear persisted state on completion
  const clearPersistedState = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(WIZARD_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  // Focus input on step 2
  useEffect(() => {
    if (state.step === 2) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [state.step]);

  // Track step changes
  useEffect(() => {
    if (state.step === 2) {
      markStepStart('location_started');
    } else if (state.step === 4) {
      markStepStart('item_started');
    }
  }, [state.step]);

  // Generate home name from address
  const generateHomeNameFromAddress = (address: string): string => {
    const cleaned = address.replace(/\b(apt|apartment|unit|suite|ste|#)\s*\w*/gi, '').trim();
    const parts = cleaned.split(',')[0].trim().split(/\s+/);
    const withoutNumber = parts.filter((p) => !/^\d+$/.test(p));
    if (withoutNumber.length >= 2) {
      return withoutNumber.slice(0, 3).join(' ');
    }
    return 'My Home';
  };

  // Step 1: Welcome - just proceed to next step
  const handleWelcomeContinue = () => {
    setState((prev) => ({ ...prev, step: 2 }));
  };

  // Step 2: Create location
  const handleCreateLocation = async () => {
    if (!state.address.trim()) return;

    setIsLoading(true);
    setError(null);

    const homeName = generateHomeNameFromAddress(state.address);
    setState((prev) => ({ ...prev, locationName: homeName }));

    try {
      const response = await fetch('/api/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: homeName,
          type: 'home',
          address: state.address.trim(),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create home');
      }

      const result = await response.json();
      markStepComplete('location_started');
      markStepStart('location_created');

      setState((prev) => ({
        ...prev,
        step: 3,
        locationId: result.data.id,
        locationName: homeName,
      }));
    } catch (err) {
      logError(err, {
        componentName: 'OnboardingWizard',
        userAction: 'createLocation',
      });
      setError(err instanceof Error ? err.message : 'Failed to create home');
    } finally {
      setIsLoading(false);
    }
  };

  // Step 3: Toggle room selection
  const toggleRoom = (roomName: string) => {
    setState((prev) => ({
      ...prev,
      selectedRooms: prev.selectedRooms.includes(roomName)
        ? prev.selectedRooms.filter((r) => r !== roomName)
        : [...prev.selectedRooms, roomName],
    }));
  };

  // Step 3: Create rooms/areas
  const handleCreateRooms = async () => {
    if (!state.locationId || state.selectedRooms.length === 0) return;

    setIsLoading(true);
    setError(null);

    try {
      const newAreaIds: Record<string, string> = {};

      for (const roomName of state.selectedRooms) {
        const room = ROOM_OPTIONS.find((r) => r.name === roomName);
        const response = await fetch(`/api/locations/${state.locationId}/areas`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: roomName,
            type: room?.type || 'room',
          }),
        });

        if (response.ok) {
          const result = await response.json();
          newAreaIds[roomName] = result.data.id;
        }
      }

      markStepComplete('location_created');

      setState((prev) => ({
        ...prev,
        step: 4,
        areaIds: newAreaIds,
      }));
    } catch (err) {
      logError(err, {
        componentName: 'OnboardingWizard',
        userAction: 'createRooms',
      });
      setError('Failed to create some rooms, but continuing anyway.');
      setState((prev) => ({ ...prev, step: 4 }));
    } finally {
      setIsLoading(false);
    }
  };

  // Step 4: Handle photo capture
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setError(null);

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
          componentName: 'OnboardingWizard',
        });
      }

      setState((prev) => ({
        ...prev,
        capturedImage: `data:image/jpeg;base64,${finalData}`,
      }));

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

        if (result.data && result.data.length > 0) {
          setState((prev) => ({ ...prev, detectedItem: result.data[0] }));
        } else {
          setState((prev) => ({ ...prev, detectedItem: { name: 'New Item' } }));
        }
      } catch (err) {
        logError(err, {
          componentName: 'OnboardingWizard',
          userAction: 'analyzeImage',
        });
        setState((prev) => ({ ...prev, detectedItem: { name: 'New Item' } }));
      } finally {
        setIsLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Step 4: Save the captured item
  const handleSaveItem = async () => {
    if (!state.detectedItem || !state.capturedImage || !state.locationId) return;

    setIsLoading(true);
    setError(null);

    try {
      // Upload the image
      const blob = await fetch(state.capturedImage).then((r) => r.blob());
      const formData = new FormData();
      formData.append('file', blob, 'capture.jpg');

      const uploadResponse = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      let imageUrl: string | undefined;
      if (uploadResponse.ok) {
        const uploadResult = await uploadResponse.json();
        imageUrl = uploadResult.data?.url;
      }

      // Get the first area
      const firstAreaId = Object.values(state.areaIds)[0];

      // Create the item
      const itemResponse = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: state.detectedItem.name,
          category: state.detectedItem.category,
          subCategory: state.detectedItem.subCategory,
          value: state.detectedItem.estimatedValue,
          condition: state.detectedItem.condition,
          currentLocationId: state.locationId,
          currentAreaId: firstAreaId,
          images: imageUrl ? [imageUrl] : [],
          aiExtractedData: {
            ...state.detectedItem,
            capturedAt: new Date().toISOString(),
            captureMethod: 'onboarding-wizard',
          },
          state: 'ACTIVE',
        }),
      });

      if (!itemResponse.ok) {
        const errorData = await itemResponse.json();
        throw new Error(errorData.error || 'Failed to save item');
      }

      const itemResult = await itemResponse.json();

      markStepComplete('item_started');
      markStepComplete('item_saved');
      markOnboardingCompleted();

      // Mark onboarding complete in database
      await fetch('/api/user/onboarding-complete', { method: 'POST' });

      clearPersistedState();

      setState((prev) => ({
        ...prev,
        step: 5,
        itemId: itemResult.data.id,
      }));
    } catch (err) {
      logError(err, {
        componentName: 'OnboardingWizard',
        userAction: 'saveItem',
      });
      setError(err instanceof Error ? err.message : 'Failed to save item');
    } finally {
      setIsLoading(false);
    }
  };

  // Step 4: Skip item capture
  const handleSkipItem = async () => {
    markStepComplete('item_started');
    markOnboardingCompleted();

    // Mark onboarding complete in database
    await fetch('/api/user/onboarding-complete', { method: 'POST' });

    clearPersistedState();

    setState((prev) => ({ ...prev, step: 5 }));
  };

  // Final step: Complete and go to dashboard
  const handleFinish = () => {
    onComplete?.();
    router.push('/');
    router.refresh();
  };

  // Skip entire wizard
  const handleSkipWizard = async () => {
    markOnboardingCompleted();
    await fetch('/api/user/onboarding-complete', { method: 'POST' });
    clearPersistedState();
    onSkip?.();
    router.push('/');
    router.refresh();
  };

  // Clear captured image to retake
  const handleRetakePhoto = () => {
    setState((prev) => ({
      ...prev,
      capturedImage: null,
      detectedItem: null,
    }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        capture="environment"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Header with progress */}
      <header className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b">
        <div className="flex items-center justify-between p-4 max-w-lg mx-auto">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Sparkles className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="font-semibold text-sm">Setup Wizard</h1>
              <p className="text-xs text-muted-foreground">
                Step {state.step} of 5 &middot; {STEP_TITLES[state.step - 1]}
              </p>
            </div>
          </div>
          {state.step < 5 && (
            <button
              type="button"
              onClick={handleSkipWizard}
              className="text-xs text-muted-foreground hover:text-foreground p-2"
              aria-label="Skip wizard"
            >
              Skip
            </button>
          )}
        </div>

        {/* Progress bar */}
        <div className="h-1 bg-muted">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${(state.step / 5) * 100}%` }}
          />
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto p-4 pb-24">
        <div className="max-w-lg mx-auto space-y-6">
          {/* Step 1: Welcome */}
          {state.step === 1 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
              <div className="text-center space-y-4 pt-8">
                <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                  <Package className="h-10 w-10 text-primary" />
                </div>
                <h2 className="text-2xl font-bold tracking-tight">Welcome to Possessions</h2>
                <p className="text-muted-foreground max-w-sm mx-auto">
                  Let&apos;s set up your home inventory in just a few steps. You&apos;ll know what you own, where it is, and what it&apos;s worth.
                </p>
              </div>

              <Card>
                <CardContent className="pt-6 space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                        <Home className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">Add your home</p>
                        <p className="text-xs text-muted-foreground">Enter your address to get started</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                        <MapPin className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">Set up rooms</p>
                        <p className="text-xs text-muted-foreground">Choose the rooms in your home</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                        <Camera className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">Add your first item</p>
                        <p className="text-xs text-muted-foreground">Take a photo and AI will do the rest</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Button
                onClick={handleWelcomeContinue}
                className="w-full min-h-[48px]"
                size="lg"
              >
                Get Started
                <ChevronRight className="h-5 w-5 ml-2" />
              </Button>
            </div>
          )}

          {/* Step 2: Add location */}
          {state.step === 2 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold tracking-tight">Add your home</h2>
                <p className="text-sm text-muted-foreground">
                  Enter your address to create your first location.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="address" className="text-sm font-medium">
                    Home address
                  </label>
                  <Input
                    ref={inputRef}
                    id="address"
                    value={state.address}
                    onChange={(e) => setState((prev) => ({ ...prev, address: e.target.value }))}
                    placeholder="123 Main Street, City, State"
                    className="min-h-[48px]"
                    disabled={isLoading}
                  />
                </div>

                {error && (
                  <p className="text-sm text-destructive">{error}</p>
                )}

                <Button
                  onClick={handleCreateLocation}
                  className="w-full min-h-[48px]"
                  size="lg"
                  disabled={!state.address.trim() || isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      Continue
                      <ChevronRight className="h-5 w-5 ml-2" />
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Add rooms */}
          {state.step === 3 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold tracking-tight">Add rooms to {state.locationName}</h2>
                <p className="text-sm text-muted-foreground">
                  Select the rooms in your home. You can add more later.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {ROOM_OPTIONS.map((room) => {
                  const isSelected = state.selectedRooms.includes(room.name);
                  return (
                    <button
                      key={room.name}
                      type="button"
                      onClick={() => toggleRoom(room.name)}
                      className={`flex items-center gap-3 p-4 rounded-lg border-2 transition-all min-h-[56px] ${
                        isSelected
                          ? 'bg-primary/10 border-primary text-primary'
                          : 'border-muted hover:border-primary/50'
                      }`}
                    >
                      {isSelected ? <Check className="h-5 w-5" /> : room.icon}
                      <span className="font-medium text-sm">{room.name}</span>
                    </button>
                  );
                })}
              </div>

              {error && (
                <p className="text-sm text-destructive">{error}</p>
              )}

              <Button
                onClick={handleCreateRooms}
                className="w-full min-h-[48px]"
                size="lg"
                disabled={state.selectedRooms.length === 0 || isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                    Creating {state.selectedRooms.length} rooms...
                  </>
                ) : (
                  <>
                    Add {state.selectedRooms.length} Room{state.selectedRooms.length !== 1 ? 's' : ''}
                    <ChevronRight className="h-5 w-5 ml-2" />
                  </>
                )}
              </Button>
            </div>
          )}

          {/* Step 4: Capture first item */}
          {state.step === 4 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold tracking-tight">Add your first item</h2>
                <p className="text-sm text-muted-foreground">
                  Take a photo of any item and AI will identify it automatically.
                </p>
              </div>

              {!state.capturedImage ? (
                <Card className="border-dashed">
                  <CardContent className="pt-6 pb-6 text-center space-y-4">
                    <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                      <Camera className="h-10 w-10 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium">Capture an item</p>
                      <p className="text-sm text-muted-foreground">
                        Point your camera at any item in your home
                      </p>
                    </div>
                    <Button
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[48px]"
                      size="lg"
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                          Analyzing...
                        </>
                      ) : (
                        <>
                          <Camera className="h-5 w-5 mr-2" />
                          Take Photo
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardContent className="pt-6 space-y-4">
                    <div className="flex items-start gap-4">
                      <div className="w-24 h-24 rounded-lg overflow-hidden bg-muted flex-shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={state.capturedImage}
                          alt="Captured item"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        {state.detectedItem ? (
                          <>
                            <h3 className="font-semibold truncate">{state.detectedItem.name}</h3>
                            {state.detectedItem.category && (
                              <Badge variant="secondary" className="mt-1">
                                {state.detectedItem.category}
                              </Badge>
                            )}
                            {state.detectedItem.estimatedValue && (
                              <p className="text-sm text-muted-foreground mt-1">
                                ~${state.detectedItem.estimatedValue.toLocaleString()}
                              </p>
                            )}
                          </>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span className="text-sm text-muted-foreground">Analyzing...</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {state.detectedItem && (
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          onClick={handleRetakePhoto}
                          className="flex-1 min-h-[48px]"
                          disabled={isLoading}
                        >
                          Retake
                        </Button>
                        <Button
                          onClick={handleSaveItem}
                          className="flex-1 min-h-[48px]"
                          disabled={isLoading}
                        >
                          {isLoading ? (
                            <>
                              <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                              Saving...
                            </>
                          ) : (
                            <>
                              <Check className="h-5 w-5 mr-2" />
                              Save Item
                            </>
                          )}
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {error && (
                <p className="text-sm text-destructive">{error}</p>
              )}

              <button
                type="button"
                onClick={handleSkipItem}
                className="w-full text-sm text-muted-foreground hover:text-foreground py-2"
                disabled={isLoading}
              >
                Skip for now
              </button>
            </div>
          )}

          {/* Step 5: Success */}
          {state.step === 5 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
              <div className="text-center space-y-4 pt-8">
                <div className="h-20 w-20 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mx-auto">
                  <Check className="h-10 w-10 text-green-600 dark:text-green-400" />
                </div>
                <h2 className="text-2xl font-bold tracking-tight">You&apos;re all set!</h2>
                <p className="text-muted-foreground max-w-sm mx-auto">
                  Your home is ready. You can now start adding more items to track your inventory.
                </p>
              </div>

              <Card>
                <CardContent className="pt-6 space-y-3">
                  <div className="flex items-center gap-3 text-sm">
                    <Check className="h-5 w-5 text-green-600" />
                    <span>Created <strong>{state.locationName}</strong></span>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <Check className="h-5 w-5 text-green-600" />
                    <span>Added <strong>{Object.keys(state.areaIds).length} rooms</strong></span>
                  </div>
                  {state.itemId && (
                    <div className="flex items-center gap-3 text-sm">
                      <Check className="h-5 w-5 text-green-600" />
                      <span>Saved your first item</span>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Button
                onClick={handleFinish}
                className="w-full min-h-[48px]"
                size="lg"
              >
                Go to Dashboard
                <ArrowRight className="h-5 w-5 ml-2" />
              </Button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

OnboardingWizard.displayName = 'OnboardingWizard';

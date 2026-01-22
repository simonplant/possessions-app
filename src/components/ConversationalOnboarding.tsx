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
  Plus,
  X,
  Loader2,
  Sparkles,
  Edit2,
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
 * ConversationalOnboarding - AI-guided onboarding flow
 *
 * AI-ONBOARD-001: Conversational setup with smart defaults
 *
 * Flow:
 * 1. "Hi! Let's set up your home. What's your address?"
 * 2. Auto-create building from address (with typical rooms)
 * 3. "I've added typical rooms. Want to adjust?"
 * 4. "Let's add your first item. Take a photo!"
 * 5. AI handles entire first-item capture flow
 * 6. Success: "Great! You've started your inventory."
 *
 * Target: Onboarding feels like conversation, not forms
 */

type OnboardingStep =
  | 'welcome'
  | 'address'
  | 'creating-home'
  | 'rooms-suggested'
  | 'rooms-confirmed'
  | 'first-item-prompt'
  | 'capturing'
  | 'analyzing'
  | 'item-confirm'
  | 'saving'
  | 'complete';

interface Message {
  id: string;
  type: 'assistant' | 'user' | 'system';
  content: string;
  timestamp: number;
}

interface RoomSuggestion {
  name: string;
  type: string;
  icon: React.ReactNode;
  selected: boolean;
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

interface ConversationalOnboardingProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete?: () => void;
}

const DEFAULT_ROOMS: RoomSuggestion[] = [
  { name: 'Living Room', type: 'room', icon: <Home className="w-4 h-4" />, selected: true },
  { name: 'Kitchen', type: 'room', icon: <ChefHat className="w-4 h-4" />, selected: true },
  { name: 'Bedroom', type: 'room', icon: <Bed className="w-4 h-4" />, selected: true },
  { name: 'Bathroom', type: 'room', icon: <Bath className="w-4 h-4" />, selected: true },
];

const ADDITIONAL_ROOMS: RoomSuggestion[] = [
  { name: 'Garage', type: 'zone', icon: <Car className="w-4 h-4" />, selected: false },
  { name: 'Office', type: 'room', icon: <Briefcase className="w-4 h-4" />, selected: false },
  { name: 'Basement', type: 'zone', icon: <ArrowDown className="w-4 h-4" />, selected: false },
  { name: 'Attic', type: 'zone', icon: <ArrowUp className="w-4 h-4" />, selected: false },
];

export function ConversationalOnboarding({
  isOpen,
  onClose,
  onComplete,
}: ConversationalOnboardingProps) {
  const router = useRouter();
  const [step, setStep] = useState<OnboardingStep>('welcome');
  const [messages, setMessages] = useState<Message[]>([]);
  const [address, setAddress] = useState('');
  const [_homeName, setHomeName] = useState('');
  const [rooms, setRooms] = useState<RoomSuggestion[]>([
    ...DEFAULT_ROOMS.map((r) => ({ ...r })),
    ...ADDITIONAL_ROOMS.map((r) => ({ ...r })),
  ]);
  const [locationId, setLocationId] = useState<string | null>(null);
  const [areaIds, setAreaIds] = useState<Record<string, string>>({});
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [detectedItem, setDetectedItem] = useState<DetectedItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Define message helpers first (before useEffects that use them)
  const addAssistantMessage = useCallback((content: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        type: 'assistant',
        content,
        timestamp: Date.now(),
      },
    ]);
  }, []);

  const addUserMessage = useCallback((content: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        type: 'user',
        content,
        timestamp: Date.now(),
      },
    ]);
  }, []);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Start conversation when opened
  useEffect(() => {
    if (isOpen && step === 'welcome' && messages.length === 0) {
      markStepStart('location_started');
      addAssistantMessage("Hi! I'm here to help you set up your home inventory. Let's start by adding your home.");
      setTimeout(() => {
        addAssistantMessage("What's your address? This helps me set up your home with the right details.");
        setStep('address');
        setTimeout(() => inputRef.current?.focus(), 100);
      }, 800);
    }
  }, [isOpen, step, messages.length, addAssistantMessage]);

  // Reset when closed
  useEffect(() => {
    if (!isOpen) {
      setStep('welcome');
      setMessages([]);
      setAddress('');
      setHomeName('');
      setRooms([
        ...DEFAULT_ROOMS.map((r) => ({ ...r })),
        ...ADDITIONAL_ROOMS.map((r) => ({ ...r })),
      ]);
      setLocationId(null);
      setAreaIds({});
      setCapturedImage(null);
      setDetectedItem(null);
      setError(null);
      setIsProcessing(false);
    }
  }, [isOpen]);

  // Handle address submission
  const handleAddressSubmit = useCallback(async () => {
    if (!address.trim()) return;

    addUserMessage(address);
    setStep('creating-home');
    setIsProcessing(true);

    // Generate home name from address (use street name or first part)
    const generatedName = generateHomeNameFromAddress(address);
    setHomeName(generatedName);

    addAssistantMessage(`Great! Setting up "${generatedName}"...`);

    try {
      // Create the location
      const response = await fetch('/api/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: generatedName,
          type: 'home',
          address: address.trim(),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create home');
      }

      const result = await response.json();
      setLocationId(result.data.id);
      markStepComplete('location_started');
      markStepStart('location_created');

      // Show room suggestions
      setTimeout(() => {
        addAssistantMessage(
          "I've set up your home with these typical rooms. You can adjust them if needed:"
        );
        setStep('rooms-suggested');
        setIsProcessing(false);
      }, 500);
    } catch (err) {
      logError(err, {
        componentName: 'ConversationalOnboarding',
        userAction: 'createHome',
      });
      setError(err instanceof Error ? err.message : 'Failed to create home');
      addAssistantMessage("Sorry, I couldn't create your home. Please try again.");
      setStep('address');
      setIsProcessing(false);
    }
  }, [address, addUserMessage, addAssistantMessage]);

  // Toggle room selection
  const toggleRoom = useCallback((roomName: string) => {
    setRooms((prev) =>
      prev.map((r) => (r.name === roomName ? { ...r, selected: !r.selected } : r))
    );
  }, []);

  // Confirm room selection
  const confirmRooms = useCallback(async () => {
    if (!locationId) return;

    setStep('rooms-confirmed');
    setIsProcessing(true);

    const selectedRooms = rooms.filter((r) => r.selected);
    const roomNames = selectedRooms.map((r) => r.name).join(', ');
    addUserMessage(`Add: ${roomNames}`);

    addAssistantMessage('Creating your rooms...');

    try {
      const newAreaIds: Record<string, string> = {};

      // Create all selected rooms
      for (const room of selectedRooms) {
        const response = await fetch(`/api/locations/${locationId}/areas`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: room.name,
            type: room.type,
          }),
        });

        if (response.ok) {
          const result = await response.json();
          newAreaIds[room.name] = result.data.id;
        }
      }

      setAreaIds(newAreaIds);
      markStepComplete('location_created');

      // Prompt for first item
      setTimeout(() => {
        addAssistantMessage(
          `Your home is ready with ${selectedRooms.length} rooms. Now let's add your first item - just take a photo and I'll handle the rest.`
        );
        setStep('first-item-prompt');
        setIsProcessing(false);
        markStepStart('item_started');
      }, 500);
    } catch (err) {
      logError(err, {
        componentName: 'ConversationalOnboarding',
        userAction: 'createRooms',
      });
      addAssistantMessage("I couldn't create all the rooms, but your home is set up. Let's continue.");
      setStep('first-item-prompt');
      setIsProcessing(false);
      markStepStart('item_started');
    }
  }, [locationId, rooms, addUserMessage, addAssistantMessage]);

  // Handle photo capture
  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setStep('capturing');
      addUserMessage('(Photo captured)');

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
            componentName: 'ConversationalOnboarding',
          });
        }

        setCapturedImage(`data:image/jpeg;base64,${finalData}`);
        setStep('analyzing');
        addAssistantMessage("Analyzing your photo...");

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
            setDetectedItem(result.data[0]);
            addAssistantMessage(
              `I found a ${result.data[0].name}! Here's what I detected. Does this look right?`
            );
          } else {
            setDetectedItem({ name: 'New Item' });
            addAssistantMessage("I couldn't identify the item clearly. Can you tell me what it is?");
          }
          setStep('item-confirm');
        } catch (err) {
          logError(err, {
            componentName: 'ConversationalOnboarding',
            userAction: 'analyzeImage',
          });
          addAssistantMessage("I couldn't analyze the photo. Let's try again or skip for now.");
          setStep('first-item-prompt');
        }
      };
      reader.readAsDataURL(file);
    },
    [addUserMessage, addAssistantMessage]
  );

  // Confirm and save item
  const confirmItem = useCallback(async () => {
    if (!detectedItem || !capturedImage || !locationId) return;

    setStep('saving');
    setIsProcessing(true);
    addAssistantMessage('Saving your item...');

    try {
      // Upload the image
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

      // Get the first area (likely Living Room)
      const firstAreaId = Object.values(areaIds)[0];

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
          currentLocationId: locationId,
          currentAreaId: firstAreaId,
          images: imageUrl ? [imageUrl] : [],
          aiExtractedData: {
            ...detectedItem,
            capturedAt: new Date().toISOString(),
            captureMethod: 'onboarding-capture',
          },
          state: 'ACTIVE',
        }),
      });

      if (!itemResponse.ok) {
        const errorData = await itemResponse.json();
        throw new Error(errorData.error || 'Failed to create item');
      }

      markStepComplete('item_started');
      markStepComplete('item_saved');
      markOnboardingCompleted();

      setStep('complete');
      setIsProcessing(false);

      addAssistantMessage(
        `Your ${detectedItem.name} has been added! You've started your home inventory. Here's what you can do next:`
      );
    } catch (err) {
      logError(err, {
        componentName: 'ConversationalOnboarding',
        userAction: 'saveItem',
      });
      addAssistantMessage("I couldn't save the item, but your home is set up. You can add items from the dashboard.");
      setStep('complete');
      setIsProcessing(false);
    }
  }, [detectedItem, capturedImage, locationId, areaIds, addAssistantMessage]);

  // Skip item capture
  const skipItemCapture = useCallback(() => {
    markStepComplete('item_started');
    markOnboardingCompleted();
    setStep('complete');
    addAssistantMessage(
      "No problem! Your home is set up and ready. You can add items anytime from the dashboard."
    );
  }, [addAssistantMessage]);

  // Complete onboarding
  const handleComplete = useCallback(() => {
    onComplete?.();
    onClose();
    router.push('/');
    router.refresh();
  }, [onComplete, onClose, router]);

  if (!isOpen) return null;

  const selectedRoomCount = rooms.filter((r) => r.selected).length;

  return (
    <div className="fixed inset-0 z-50 bg-background">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        capture="environment"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b">
        <div className="flex items-center justify-between p-4 max-w-lg mx-auto">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-primary" />
            </div>
            <span className="font-medium">Setup Assistant</span>
          </div>
          {step === 'complete' ? (
            <Button size="sm" onClick={handleComplete}>
              Done
            </Button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full hover:bg-muted"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 pb-32 max-w-lg mx-auto">
        <div className="space-y-4">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2 ${
                  message.type === 'user'
                    ? 'bg-primary text-primary-foreground rounded-br-sm'
                    : 'bg-muted rounded-bl-sm'
                }`}
              >
                <p className="text-sm">{message.content}</p>
              </div>
            </div>
          ))}

          {/* Room selection UI */}
          {step === 'rooms-suggested' && (
            <Card className="animate-in fade-in slide-in-from-bottom-2">
              <CardContent className="pt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {rooms.map((room) => (
                    <button
                      key={room.name}
                      onClick={() => toggleRoom(room.name)}
                      className={`flex items-center gap-2 p-3 rounded-lg border-2 transition-all min-h-[44px] ${
                        room.selected
                          ? 'bg-primary/10 border-primary text-primary'
                          : 'border-muted hover:border-primary/50'
                      }`}
                    >
                      {room.selected ? <Check className="w-4 h-4" /> : room.icon}
                      <span className="text-sm font-medium">{room.name}</span>
                    </button>
                  ))}
                </div>
                <Button onClick={confirmRooms} className="w-full" disabled={selectedRoomCount === 0}>
                  {selectedRoomCount > 0
                    ? `Add ${selectedRoomCount} Room${selectedRoomCount > 1 ? 's' : ''}`
                    : 'Select at least one room'}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Item capture prompt */}
          {step === 'first-item-prompt' && (
            <Card className="animate-in fade-in slide-in-from-bottom-2">
              <CardContent className="pt-4 space-y-4">
                <div className="flex gap-2">
                  <Button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1"
                    size="lg"
                  >
                    <Camera className="h-5 w-5 mr-2" />
                    Take Photo
                  </Button>
                </div>
                <button
                  onClick={skipItemCapture}
                  className="w-full text-sm text-muted-foreground hover:text-foreground py-2"
                >
                  Skip for now
                </button>
              </CardContent>
            </Card>
          )}

          {/* Analyzing state */}
          {step === 'analyzing' && (
            <div className="flex justify-center py-4">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">Analyzing...</span>
              </div>
            </div>
          )}

          {/* Item confirmation UI */}
          {step === 'item-confirm' && detectedItem && (
            <Card className="animate-in fade-in slide-in-from-bottom-2">
              <CardContent className="pt-4 space-y-4">
                <div className="flex items-start gap-3">
                  {capturedImage && (
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-muted flex-shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={capturedImage} alt="Captured" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium truncate">{detectedItem.name}</h3>
                    {detectedItem.category && (
                      <Badge variant="secondary" className="mt-1">
                        {detectedItem.category}
                      </Badge>
                    )}
                    {detectedItem.estimatedValue && (
                      <p className="text-sm text-muted-foreground mt-1">
                        ~${detectedItem.estimatedValue.toLocaleString()}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setStep('first-item-prompt')}>
                    <Edit2 className="h-4 w-4 mr-2" />
                    Retake
                  </Button>
                  <Button className="flex-1" onClick={confirmItem}>
                    <Check className="h-4 w-4 mr-2" />
                    Save
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Saving state */}
          {step === 'saving' && (
            <div className="flex justify-center py-4">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">Saving...</span>
              </div>
            </div>
          )}

          {/* Completion actions */}
          {step === 'complete' && (
            <Card className="animate-in fade-in slide-in-from-bottom-2">
              <CardContent className="pt-4 space-y-3">
                <Button variant="outline" className="w-full justify-start" onClick={handleComplete}>
                  <Home className="h-4 w-4 mr-2" />
                  Go to Dashboard
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => {
                    onClose();
                    router.push('/items/new');
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Another Item
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => {
                    if (locationId) {
                      onClose();
                      router.push(`/locations/${locationId}`);
                    }
                  }}
                >
                  <MapPin className="h-4 w-4 mr-2" />
                  View Your Home
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Error display */}
          {error && (
            <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-sm">{error}</div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input area - only show for address step */}
      {step === 'address' && (
        <div className="fixed bottom-0 left-0 right-0 bg-background border-t p-4">
          <div className="max-w-lg mx-auto">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddressSubmit();
              }}
              className="flex gap-2"
            >
              <Input
                ref={inputRef}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Enter your address..."
                className="flex-1"
                disabled={isProcessing}
              />
              <Button type="submit" disabled={!address.trim() || isProcessing}>
                {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Next'}
              </Button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Generate a friendly home name from an address
 * Examples:
 * - "123 Main Street, Denver, CO" -> "Main Street"
 * - "456 Oak Ave Apt 2B" -> "Oak Ave"
 * - "789 Pine Road" -> "Pine Road"
 */
function generateHomeNameFromAddress(address: string): string {
  // Remove apartment/unit numbers
  const cleaned = address
    .replace(/\b(apt|apartment|unit|suite|ste|#)\s*\w*/gi, '')
    .trim();

  // Try to extract street name
  const parts = cleaned.split(',')[0].trim().split(/\s+/);

  // Remove leading numbers (street number)
  const withoutNumber = parts.filter((p) => !/^\d+$/.test(p));

  if (withoutNumber.length >= 2) {
    // Take first 2-3 words of street name
    return withoutNumber.slice(0, 3).join(' ');
  }

  // Fallback to "My Home"
  return 'My Home';
}

'use client';

import { useState } from 'react';
import { CheckCircle, MapPin, AlertTriangle, X, DollarSign, Calendar } from 'lucide-react';
import { toast } from 'sonner';
import { LocationPicker, LocationPath } from '@/components/LocationPicker';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { logError } from '@/lib/error-logger';

interface HighValueItem {
  item: {
    id: string;
    name: string;
    value: string | null;
    images: string[] | null;
    category: string | null;
    currentLocation: { id: string; name: string } | null;
    currentArea: { id: string; name: string } | null;
    currentContainer: { id: string; name: string } | null;
    lastVerifiedAt: Date | null;
  };
  daysSinceVerified: number;
  isOverdue: boolean;
}

interface HighValueVerificationPromptProps {
  item: HighValueItem;
  onVerified: () => void;
  onDismiss: () => void;
  remainingPrompts: number;
}

export function HighValueVerificationPrompt({
  item,
  onVerified,
  onDismiss,
  remainingPrompts,
}: HighValueVerificationPromptProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);

  const handleVerify = async (
    status: 'confirmed' | 'moved' | 'not_found',
    newLocation?: LocationPath
  ) => {
    if (isProcessing) return;

    setIsProcessing(true);

    try {
      const body: Record<string, unknown> = { status };

      if (status === 'moved' && newLocation) {
        body.newLocationId = newLocation.location.id;
        body.newAreaId = newLocation.area.id;
      }

      const response = await fetch(`/api/items/${item.item.id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error('Failed to verify item');
      }

      toast.success(
        status === 'confirmed'
          ? 'Item verified!'
          : status === 'moved'
            ? 'Item location updated!'
            : 'Item marked as missing'
      );
      onVerified();
    } catch (error) {
      logError(error, { componentName: 'HighValueVerificationPrompt', userAction: 'verifyItem' });
      toast.error('Failed to verify item. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMovedClick = () => {
    setShowLocationPicker(true);
  };

  const handleLocationSelected = (location: LocationPath) => {
    setShowLocationPicker(false);
    handleVerify('moved', location);
  };

  const handleMarkMissing = () => {
    // This would trigger the E5 workflow mentioned in the acceptance criteria
    handleVerify('not_found');
  };

  const location = [
    item.item.currentLocation?.name,
    item.item.currentArea?.name,
    item.item.currentContainer?.name,
  ]
    .filter(Boolean)
    .join(' > ');

  const formattedValue = item.item.value
    ? `$${parseFloat(item.item.value).toLocaleString()}`
    : 'Unknown value';

  return (
    <>
      <Card className="relative overflow-hidden border-primary/20 shadow-lg">
        {/* Header with dismiss */}
        <div className="absolute top-2 right-2 z-10">
          <button
            onClick={onDismiss}
            className="p-2 rounded-full bg-background/80 backdrop-blur-sm hover:bg-background transition-colors"
            aria-label="Dismiss verification prompt"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        {/* High-value badge */}
        <div className="absolute top-3 left-3 z-10">
          <Badge variant="default" className="bg-primary/90 backdrop-blur-sm">
            <DollarSign className="h-3 w-3 mr-1" />
            High Value
          </Badge>
        </div>

        {/* Item image */}
        <div className="h-40 bg-muted flex items-center justify-center">
          {item.item.images && item.item.images.length > 0 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.item.images[0]}
              alt={item.item.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="text-5xl" role="img" aria-label="Package icon">
              📦
            </span>
          )}
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {/* Item details */}
          <div>
            <h3 className="text-lg font-semibold text-foreground">{item.item.name}</h3>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-primary font-medium">{formattedValue}</span>
              {item.item.category && (
                <>
                  <span className="text-muted-foreground">·</span>
                  <span className="text-sm text-muted-foreground">{item.item.category}</span>
                </>
              )}
            </div>
          </div>

          {/* Location info */}
          <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg">
            <div className="flex items-center text-blue-700 dark:text-blue-400">
              <MapPin className="w-4 h-4 mr-2 flex-shrink-0" aria-hidden="true" />
              <span className="text-sm font-medium">Last known location:</span>
            </div>
            <p className="mt-1 text-sm text-blue-900 dark:text-blue-300">
              {location || 'No location set'}
            </p>
          </div>

          {/* Verification status */}
          <div className="flex items-center text-sm text-muted-foreground">
            <Calendar className="w-4 h-4 mr-2" aria-hidden="true" />
            <span>
              {item.daysSinceVerified === 0
                ? 'Verified today'
                : item.daysSinceVerified === 1
                  ? 'Last verified yesterday'
                  : `Last verified ${item.daysSinceVerified} days ago`}
            </span>
            {item.isOverdue && (
              <Badge variant="destructive" className="ml-2">
                Overdue
              </Badge>
            )}
          </div>

          {/* Question */}
          <p className="text-center text-sm text-muted-foreground font-medium">
            Is this item still at this location?
          </p>

          {/* Actions - 1 column on mobile, 3 columns on larger screens */}
          <div className="space-y-2">
            <Button
              onClick={() => handleVerify('confirmed')}
              disabled={isProcessing}
              className="w-full min-h-[44px] bg-green-600 hover:bg-green-700"
            >
              <CheckCircle className="w-4 h-4 mr-2" aria-hidden="true" />
              Still there
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                onClick={handleMovedClick}
                disabled={isProcessing}
                variant="outline"
                className="min-h-[44px]"
              >
                <MapPin className="w-4 h-4 mr-2" aria-hidden="true" />
                Update location
              </Button>

              <Button
                onClick={handleMarkMissing}
                disabled={isProcessing}
                variant="outline"
                className="min-h-[44px] border-destructive text-destructive hover:bg-destructive/10"
              >
                <AlertTriangle className="w-4 h-4 mr-2" aria-hidden="true" />
                Mark as missing
              </Button>
            </div>
          </div>

          {/* Remaining prompts info */}
          <p className="text-xs text-center text-muted-foreground">
            {remainingPrompts} verification{remainingPrompts !== 1 ? 's' : ''} remaining this week
          </p>
        </div>
      </Card>

      {/* Location Picker Dialog */}
      <LocationPicker
        value={null}
        onChange={handleLocationSelected}
        open={showLocationPicker}
        onOpenChange={setShowLocationPicker}
      />
    </>
  );
}

/**
 * Dashboard widget for high-value verification prompts
 * Shows a single prompt at a time with carousel-like behavior
 */
interface HighValueVerificationWidgetProps {
  className?: string;
}

export function HighValueVerificationWidget({ className }: HighValueVerificationWidgetProps) {
  const [items, setItems] = useState<HighValueItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingPrompts, setRemainingPrompts] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isDismissed, setIsDismissed] = useState(false);

  // Fetch high-value items on mount
  useState(() => {
    async function fetchItems() {
      try {
        const response = await fetch('/api/items/high-value-verification');
        if (response.ok) {
          const data = await response.json();
          setItems(data.data || []);
          setRemainingPrompts(data.meta?.remainingPrompts || 0);
        }
      } catch (error) {
        logError(error, {
          componentName: 'HighValueVerificationWidget',
          userAction: 'fetchItems',
        });
      } finally {
        setIsLoading(false);
      }
    }
    fetchItems();
  });

  const handleVerified = () => {
    // Move to next item or hide widget
    if (currentIndex < items.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setItems([]);
    }
    setRemainingPrompts((prev) => Math.max(0, prev - 1));
  };

  const handleDismiss = () => {
    setIsDismissed(true);
  };

  if (isLoading || isDismissed || items.length === 0 || !items[currentIndex]) {
    return null;
  }

  return (
    <div className={className}>
      <HighValueVerificationPrompt
        item={items[currentIndex]}
        onVerified={handleVerified}
        onDismiss={handleDismiss}
        remainingPrompts={remainingPrompts}
      />
    </div>
  );
}

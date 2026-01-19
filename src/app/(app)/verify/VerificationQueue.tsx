'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle, XCircle, MapPin, AlertTriangle, SkipForward } from 'lucide-react';
import { toast } from 'sonner';
import { LocationPicker, LocationPath } from '@/components/LocationPicker';
import { logError } from '@/lib/error-logger';

interface VerificationItem {
  item: {
    id: string;
    name: string;
    category: string | null;
    state: string;
    value: string | null;
    images: string[] | null;
    currentProperty?: { id: string; name: string } | null;
    currentLocation?: { id: string; name: string } | null;
    currentContainer?: { id: string; name: string } | null;
    lastVerifiedAt: Date | null;
  };
  stalenessScore: number;
  daysSinceVerified: number;
  priority: 'high' | 'medium' | 'low';
}

interface VerificationQueueProps {
  items: VerificationItem[];
}

export function VerificationQueue({ items: initialItems }: VerificationQueueProps) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [verifiedCount, setVerifiedCount] = useState(0);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<LocationPath | null>(null);

  const currentItem = items[currentIndex];

  const handleVerify = async (
    status: 'confirmed' | 'moved' | 'not_found' | 'details_wrong',
    newLocation?: LocationPath
  ) => {
    if (!currentItem || isProcessing) return;

    setIsProcessing(true);

    try {
      const body: Record<string, unknown> = { status };

      // If moved, include new location data
      if (status === 'moved' && newLocation) {
        body.newPropertyId = newLocation.property.id;
        body.newLocationId = newLocation.location.id;
      }

      const response = await fetch(`/api/items/${currentItem.item.id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error('Failed to verify item');
      }

      setVerifiedCount((prev) => prev + 1);
      goToNext();
      toast.success('Item verified successfully');
    } catch (error) {
      logError(error, { componentName: 'VerificationQueue', userAction: 'verifyItem' });
      toast.error('Failed to verify item. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMovedClick = () => {
    // Open location picker
    setShowLocationPicker(true);
  };

  const handleLocationSelected = (location: LocationPath) => {
    setSelectedLocation(location);
    setShowLocationPicker(false);
    // Submit verification with new location
    handleVerify('moved', location);
  };

  const handleDetailsWrongClick = () => {
    // Navigate to item detail page
    router.push(`/items/${currentItem.item.id}`);
  };

  const goToNext = () => {
    if (currentIndex < items.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      // All done
      setItems([]);
    }
  };

  const skip = () => {
    goToNext();
  };

  if (!currentItem || items.length === 0) {
    return (
      <div className="bg-background shadow rounded-lg p-12 text-center">
        <span className="text-6xl mb-4 block">🎉</span>
        <h3 className="text-lg font-medium text-foreground mb-2">Session Complete!</h3>
        <p className="text-muted-foreground mb-4">
          You verified {verifiedCount} item{verifiedCount !== 1 ? 's' : ''} in this session.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-primary text-white rounded-md hover:bg-primary/90 min-h-[44px]"
        >
          Start New Session
        </button>
      </div>
    );
  }

  const location = [
    currentItem.item.currentProperty?.name,
    currentItem.item.currentLocation?.name,
    currentItem.item.currentContainer?.name,
  ]
    .filter(Boolean)
    .join(' → ');

  const priorityColors = {
    high: 'bg-red-100 text-red-800',
    medium: 'bg-yellow-100 text-yellow-800',
    low: 'bg-green-100 text-green-800',
  };

  const progressPercentage = ((currentIndex + 1) / items.length) * 100;

  return (
    <div className="space-y-4">
      {/* Progress - with aria-live for screen readers */}
      <div
        className="bg-background shadow rounded-lg p-4"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-muted-foreground">
            Item {currentIndex + 1} of {items.length}
          </span>
          <span className="text-sm text-muted-foreground">{verifiedCount} verified this session</span>
        </div>
        <div className="w-full bg-muted rounded-full h-2">
          <div
            className="bg-primary h-2 rounded-full transition-all"
            style={{ width: `${progressPercentage}%` }}
            role="progressbar"
            aria-valuenow={currentIndex + 1}
            aria-valuemin={1}
            aria-valuemax={items.length}
            aria-label={`Progress: ${currentIndex + 1} of ${items.length} items`}
          />
        </div>
      </div>

      {/* Item Card */}
      <div className="bg-background shadow-lg rounded-lg overflow-hidden">
        {/* Image */}
        <div className="h-48 bg-muted flex items-center justify-center">
          {currentItem.item.images && currentItem.item.images.length > 0 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentItem.item.images[0]}
              alt={currentItem.item.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="text-6xl">📦</span>
          )}
        </div>

        {/* Details */}
        <div className="p-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h2 className="text-xl font-bold text-foreground">{currentItem.item.name}</h2>
              {currentItem.item.category && (
                <p className="text-sm text-muted-foreground">{currentItem.item.category}</p>
              )}
            </div>
            <span
              className={`px-2 py-1 text-xs font-medium rounded-full ${priorityColors[currentItem.priority]}`}
            >
              {currentItem.priority} priority
            </span>
          </div>

          {/* Location */}
          <div className="mb-4 p-3 bg-blue-50 rounded-lg">
            <div className="flex items-center text-blue-700">
              <MapPin className="w-4 h-4 mr-2" aria-hidden="true" />
              <span className="font-medium">Expected Location:</span>
            </div>
            <p className="mt-1 text-blue-900">{location || 'No location set'}</p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 mb-6 text-center">
            <div>
              <div className="text-lg font-bold text-foreground">{currentItem.daysSinceVerified}</div>
              <div className="text-xs text-muted-foreground">Days Since Verified</div>
            </div>
            <div>
              <div className="text-lg font-bold text-foreground">{currentItem.stalenessScore}</div>
              <div className="text-xs text-muted-foreground">Staleness Score</div>
            </div>
            <div>
              <div className="text-lg font-bold text-foreground">
                {currentItem.item.value ? `$${currentItem.item.value}` : '-'}
              </div>
              <div className="text-xs text-muted-foreground">Value</div>
            </div>
          </div>

          {/* Question */}
          <p className="text-center text-muted-foreground font-medium mb-4">
            Is this item still at this location?
          </p>

          {/* Actions - 2x2 grid with 44px min touch targets */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => handleVerify('confirmed')}
              disabled={isProcessing}
              className="flex items-center justify-center px-4 py-3 min-h-[44px] bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
              aria-label="Yes, item is still there"
            >
              <CheckCircle className="w-5 h-5 mr-2" aria-hidden="true" />
              Yes, Still There
            </button>
            <button
              onClick={handleMovedClick}
              disabled={isProcessing}
              className="flex items-center justify-center px-4 py-3 min-h-[44px] bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 transition-colors"
              aria-label="Item has moved to a different location"
            >
              <MapPin className="w-5 h-5 mr-2" aria-hidden="true" />
              Moved
            </button>
            <button
              onClick={() => handleVerify('not_found')}
              disabled={isProcessing}
              className="flex items-center justify-center px-4 py-3 min-h-[44px] bg-destructive text-white rounded-lg hover:bg-destructive/90 disabled:opacity-50 transition-colors"
              aria-label="Cannot find this item"
            >
              <XCircle className="w-5 h-5 mr-2" aria-hidden="true" />
              Can&apos;t Find It
            </button>
            <button
              onClick={handleDetailsWrongClick}
              disabled={isProcessing}
              className="flex items-center justify-center px-4 py-3 min-h-[44px] bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 disabled:opacity-50 transition-colors"
              aria-label="Item details are wrong, go to edit page"
            >
              <AlertTriangle className="w-5 h-5 mr-2" aria-hidden="true" />
              Details Wrong
            </button>
          </div>

          {/* Skip */}
          <button
            onClick={skip}
            disabled={isProcessing}
            className="mt-3 w-full flex items-center justify-center px-4 py-2 min-h-[44px] text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Skip this item for now"
          >
            <SkipForward className="w-4 h-4 mr-2" aria-hidden="true" />
            Skip for now
          </button>
        </div>
      </div>

      {/* Location Picker Dialog */}
      <LocationPicker
        value={selectedLocation}
        onChange={handleLocationSelected}
        open={showLocationPicker}
        onOpenChange={setShowLocationPicker}
      />
    </div>
  );
}

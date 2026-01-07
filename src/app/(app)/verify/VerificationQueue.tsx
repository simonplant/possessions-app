'use client';

import { useState } from 'react';
import { CheckCircle, XCircle, MapPin, AlertTriangle, SkipForward } from 'lucide-react';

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
  const [items, setItems] = useState(initialItems);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [verifiedCount, setVerifiedCount] = useState(0);

  const currentItem = items[currentIndex];

  const handleVerify = async (status: 'confirmed' | 'moved' | 'not_found' | 'details_wrong') => {
    if (!currentItem || isProcessing) return;

    setIsProcessing(true);

    try {
      const response = await fetch(`/api/items/${currentItem.item.id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });

      if (!response.ok) {
        throw new Error('Failed to verify item');
      }

      setVerifiedCount((prev) => prev + 1);
      goToNext();
    } catch (error) {
      console.error('Verification error:', error);
      alert('Failed to verify item. Please try again.');
    } finally {
      setIsProcessing(false);
    }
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
      <div className="bg-white shadow rounded-lg p-12 text-center">
        <span className="text-6xl mb-4 block">🎉</span>
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          Session Complete!
        </h3>
        <p className="text-gray-500 mb-4">
          You verified {verifiedCount} item{verifiedCount !== 1 ? 's' : ''} in this session.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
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

  return (
    <div className="space-y-4">
      {/* Progress */}
      <div className="bg-white shadow rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-gray-600">
            Item {currentIndex + 1} of {items.length}
          </span>
          <span className="text-sm text-gray-600">
            {verifiedCount} verified this session
          </span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className="bg-blue-600 h-2 rounded-full transition-all"
            style={{ width: `${((currentIndex + 1) / items.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Item Card */}
      <div className="bg-white shadow-lg rounded-lg overflow-hidden">
        {/* Image */}
        <div className="h-48 bg-gray-100 flex items-center justify-center">
          {currentItem.item.images && currentItem.item.images.length > 0 ? (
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
              <h2 className="text-xl font-bold text-gray-900">{currentItem.item.name}</h2>
              {currentItem.item.category && (
                <p className="text-sm text-gray-500">{currentItem.item.category}</p>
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
              <MapPin className="w-4 h-4 mr-2" />
              <span className="font-medium">Expected Location:</span>
            </div>
            <p className="mt-1 text-blue-900">{location || 'No location set'}</p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 mb-6 text-center">
            <div>
              <div className="text-lg font-bold text-gray-900">
                {currentItem.daysSinceVerified}
              </div>
              <div className="text-xs text-gray-500">Days Since Verified</div>
            </div>
            <div>
              <div className="text-lg font-bold text-gray-900">
                {currentItem.stalenessScore}
              </div>
              <div className="text-xs text-gray-500">Staleness Score</div>
            </div>
            <div>
              <div className="text-lg font-bold text-gray-900">
                {currentItem.item.value ? `$${currentItem.item.value}` : '-'}
              </div>
              <div className="text-xs text-gray-500">Value</div>
            </div>
          </div>

          {/* Question */}
          <p className="text-center text-gray-700 font-medium mb-4">
            Is this item still at this location?
          </p>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => handleVerify('confirmed')}
              disabled={isProcessing}
              className="flex items-center justify-center px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              <CheckCircle className="w-5 h-5 mr-2" />
              Yes, Still There
            </button>
            <button
              onClick={() => handleVerify('moved')}
              disabled={isProcessing}
              className="flex items-center justify-center px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              <MapPin className="w-5 h-5 mr-2" />
              Moved
            </button>
            <button
              onClick={() => handleVerify('not_found')}
              disabled={isProcessing}
              className="flex items-center justify-center px-4 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
            >
              <XCircle className="w-5 h-5 mr-2" />
              Can&apos;t Find It
            </button>
            <button
              onClick={() => handleVerify('details_wrong')}
              disabled={isProcessing}
              className="flex items-center justify-center px-4 py-3 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 disabled:opacity-50"
            >
              <AlertTriangle className="w-5 h-5 mr-2" />
              Details Wrong
            </button>
          </div>

          {/* Skip */}
          <button
            onClick={skip}
            disabled={isProcessing}
            className="mt-3 w-full flex items-center justify-center px-4 py-2 text-gray-600 hover:text-gray-900"
          >
            <SkipForward className="w-4 h-4 mr-2" />
            Skip for now
          </button>
        </div>
      </div>
    </div>
  );
}

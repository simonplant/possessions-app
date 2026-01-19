'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  Sparkles,
  ThumbsUp,
  Meh,
  ThumbsDown,
  AlertCircle,
  Camera,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConditionUpdateModal } from './ConditionUpdateModal';

type ItemCondition = 'new' | 'excellent' | 'good' | 'fair' | 'poor';

interface ConditionPhoto {
  url: string;
  takenAt: string;
  condition: ItemCondition;
  notes?: string;
}

interface ConditionEvent {
  id: string;
  eventType: string;
  previousState: string | null;
  newState: string | null;
  evidencePhotoUrl: string | null;
  notes: string | null;
  createdAt: string;
}

interface ConditionData {
  condition: ItemCondition | null;
  photos: ConditionPhoto[];
  degradationTrend: 'improving' | 'stable' | 'degrading' | 'unknown';
  resaleEstimate: {
    baseValue: number;
    conditionMultiplier: number;
    estimatedValue: number;
    condition: ItemCondition | null;
  };
}

interface ConditionSectionProps {
  itemId: string;
  itemName?: string;
  currentCondition: ItemCondition | null;
}

const CONDITION_OPTIONS: { value: ItemCondition; label: string; icon: React.ReactNode }[] = [
  { value: 'new', label: 'New', icon: <Sparkles className="h-4 w-4" /> },
  { value: 'excellent', label: 'Excellent', icon: <ThumbsUp className="h-4 w-4" /> },
  { value: 'good', label: 'Good', icon: <ThumbsUp className="h-4 w-4" /> },
  { value: 'fair', label: 'Fair', icon: <Meh className="h-4 w-4" /> },
  { value: 'poor', label: 'Poor', icon: <ThumbsDown className="h-4 w-4" /> },
];

const CONDITION_COLORS: Record<ItemCondition, string> = {
  new: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  excellent: 'bg-green-100 text-green-800 border-green-200',
  good: 'bg-blue-100 text-blue-800 border-blue-200',
  fair: 'bg-amber-100 text-amber-800 border-amber-200',
  poor: 'bg-red-100 text-red-800 border-red-200',
};

export function ConditionSection({ itemId, itemName = 'Item', currentCondition }: ConditionSectionProps) {
  const [conditionData, setConditionData] = useState<ConditionData | null>(null);
  const [timeline, setTimeline] = useState<ConditionEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  const fetchConditionData = useCallback(async () => {
    try {
      const [conditionRes, timelineRes] = await Promise.all([
        fetch(`/api/items/${itemId}/condition`),
        fetch(`/api/items/${itemId}/condition/timeline?limit=5`),
      ]);

      if (conditionRes.ok) {
        const data = await conditionRes.json();
        setConditionData(data.data);
      }

      if (timelineRes.ok) {
        const data = await timelineRes.json();
        setTimeline(data.data || []);
      }
    } catch (error) {
      logError(error, { componentName: 'ConditionSection', userAction: 'fetchConditionData' });
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    fetchConditionData();
  }, [fetchConditionData]);

  const handleUpdateSuccess = useCallback(() => {
    fetchConditionData();
  }, [fetchConditionData]);

  // Get the most recent photo for side-by-side comparison
  const previousPhoto = conditionData?.photos && conditionData.photos.length > 0
    ? conditionData.photos[conditionData.photos.length - 1]
    : null;

  const getTrendIcon = () => {
    if (!conditionData) return <Minus className="h-5 w-5 text-muted-foreground" />;
    switch (conditionData.degradationTrend) {
      case 'improving':
        return <TrendingUp className="h-5 w-5 text-green-500" />;
      case 'degrading':
        return <TrendingDown className="h-5 w-5 text-destructive" />;
      case 'stable':
        return <Minus className="h-5 w-5 text-muted-foreground" />;
      default:
        return <AlertCircle className="h-5 w-5 text-muted-foreground/50" />;
    }
  };

  const getTrendLabel = () => {
    if (!conditionData) return 'Unknown';
    switch (conditionData.degradationTrend) {
      case 'improving':
        return 'Improving';
      case 'degrading':
        return 'Degrading';
      case 'stable':
        return 'Stable';
      default:
        return 'Not enough data';
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  };

  const getConditionIcon = (condition: ItemCondition) => {
    const option = CONDITION_OPTIONS.find((o) => o.value === condition);
    return option?.icon || null;
  };

  if (loading) {
    return <div className="animate-pulse bg-muted rounded-lg h-48"></div>;
  }

  const displayCondition = conditionData?.condition || currentCondition;

  return (
    <Card id="condition-section">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <div className="flex items-center space-x-3">
          <Sparkles className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-lg">Condition Tracking</CardTitle>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowUpdateModal(true)}
          className="min-h-[44px] min-w-[44px]"
          aria-label="Update item condition"
        >
          <RefreshCw className="h-4 w-4 mr-1" aria-hidden="true" />
          Update Condition
        </Button>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Current Condition Summary */}
        <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg">
          <div>
            <p className="text-sm text-muted-foreground">Current Condition</p>
            {displayCondition ? (
              <div className="flex items-center gap-2 mt-1">
                <Badge className={CONDITION_COLORS[displayCondition]}>
                  {getConditionIcon(displayCondition)}
                  <span className="ml-1 capitalize">{displayCondition}</span>
                </Badge>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground mt-1">Not set</p>
            )}
          </div>
          <div className="text-right">
            <div className="flex items-center justify-end space-x-2">
              {getTrendIcon()}
              <span className="text-sm font-medium">{getTrendLabel()}</span>
            </div>
            {conditionData?.resaleEstimate && conditionData.resaleEstimate.baseValue > 0 && (
              <p className="text-xs text-muted-foreground mt-1">
                Est. resale: {formatCurrency(conditionData.resaleEstimate.estimatedValue)}
                <span className="ml-1">
                  ({Math.round(conditionData.resaleEstimate.conditionMultiplier * 100)}% of base)
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Condition Update Modal */}
        <ConditionUpdateModal
          itemId={itemId}
          itemName={itemName}
          isOpen={showUpdateModal}
          onClose={() => setShowUpdateModal(false)}
          onSuccess={handleUpdateSuccess}
          currentCondition={displayCondition}
          previousPhoto={previousPhoto}
        />

        {/* Condition Photos */}
        {conditionData?.photos && conditionData.photos.length > 0 && (
          <div>
            <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
              <Camera className="h-4 w-4" />
              Condition Photos
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-3">
              {conditionData.photos.map((photo, idx) => (
                <div key={idx} className="relative group">
                  <a
                    href={photo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block aspect-square relative"
                  >
                    <Image
                      src={photo.url}
                      alt={`Condition photo ${idx + 1}`}
                      fill
                      sizes="(max-width: 640px) 33vw, (max-width: 1024px) 25vw, 20vw"
                      className="object-cover rounded-lg border group-hover:opacity-90 transition-opacity"
                    />
                  </a>
                  <div className="absolute bottom-1 left-1 right-1">
                    <Badge
                      className={`text-xs ${CONDITION_COLORS[photo.condition]} opacity-90`}
                    >
                      {photo.condition}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Condition Timeline */}
        {timeline.length > 0 ? (
          <div>
            <h3 className="text-sm font-medium mb-3">Condition History</h3>
            <div className="flow-root">
              <ul className="-mb-8">
                {timeline.map((event, idx) => (
                  <li key={event.id}>
                    <div className="relative pb-8">
                      {idx !== timeline.length - 1 && (
                        <span
                          className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-muted"
                          aria-hidden="true"
                        />
                      )}
                      <div className="relative flex space-x-3">
                        <div>
                          <span className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
                            <Sparkles className="h-4 w-4 text-primary" />
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm flex items-baseline justify-between">
                            <span className="font-medium">
                              {event.previousState && (
                                <>
                                  <span className="capitalize">{event.previousState}</span>
                                  <span className="mx-2 text-muted-foreground">&rarr;</span>
                                </>
                              )}
                              <span className="capitalize">{event.newState || 'Unknown'}</span>
                            </span>
                            <span className="text-muted-foreground text-xs">
                              {new Date(event.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          {event.notes && (
                            <p className="mt-1 text-xs text-muted-foreground">{event.notes}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="text-center py-6 text-muted-foreground">
            <Sparkles className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <p className="mt-2 text-sm">No condition history yet</p>
            <p className="text-xs">Track condition changes over time to monitor degradation</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Plus,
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

export function ConditionSection({ itemId, currentCondition }: ConditionSectionProps) {
  const [conditionData, setConditionData] = useState<ConditionData | null>(null);
  const [timeline, setTimeline] = useState<ConditionEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUpdateForm, setShowUpdateForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedCondition, setSelectedCondition] = useState<ItemCondition | ''>('');
  const [notes, setNotes] = useState('');

  async function fetchConditionData() {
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
  }

  useEffect(() => {
    fetchConditionData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  const handleUpdateCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCondition) return;

    setSubmitting(true);
    try {
      const res = await fetch(`/api/items/${itemId}/condition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          condition: selectedCondition,
          notes: notes || undefined,
        }),
      });

      if (res.ok) {
        await fetchConditionData();
        setShowUpdateForm(false);
        setSelectedCondition('');
        setNotes('');
      }
    } catch (error) {
      logError(error, { componentName: 'ConditionSection', userAction: 'updateCondition' });
    } finally {
      setSubmitting(false);
    }
  };

  const getTrendIcon = () => {
    if (!conditionData) return <Minus className="h-5 w-5 text-gray-400" />;
    switch (conditionData.degradationTrend) {
      case 'improving':
        return <TrendingUp className="h-5 w-5 text-green-500" />;
      case 'degrading':
        return <TrendingDown className="h-5 w-5 text-red-500" />;
      case 'stable':
        return <Minus className="h-5 w-5 text-gray-400" />;
      default:
        return <AlertCircle className="h-5 w-5 text-gray-300" />;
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
    return <div className="animate-pulse bg-gray-100 rounded-lg h-48"></div>;
  }

  const displayCondition = conditionData?.condition || currentCondition;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <div className="flex items-center space-x-3">
          <Sparkles className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-lg">Condition Tracking</CardTitle>
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowUpdateForm(!showUpdateForm)}>
          <Plus className="h-4 w-4 mr-1" />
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

        {/* Update Condition Form */}
        {showUpdateForm && (
          <form onSubmit={handleUpdateCondition} className="p-4 border rounded-lg space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">New Condition</label>
              <div className="grid grid-cols-5 gap-2">
                {CONDITION_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setSelectedCondition(option.value)}
                    className={`flex flex-col items-center p-3 rounded-lg border transition-colors ${
                      selectedCondition === option.value
                        ? CONDITION_COLORS[option.value]
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    {option.icon}
                    <span className="text-xs mt-1">{option.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Notes (optional)</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 border rounded-md text-sm"
                placeholder="Describe the condition change..."
                rows={2}
              />
            </div>

            <div className="flex justify-end space-x-3">
              <Button type="button" variant="outline" onClick={() => setShowUpdateForm(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!selectedCondition || submitting}>
                {submitting ? 'Saving...' : 'Update Condition'}
              </Button>
            </div>
          </form>
        )}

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
                          className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200"
                          aria-hidden="true"
                        />
                      )}
                      <div className="relative flex space-x-3">
                        <div>
                          <span className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
                            <Sparkles className="h-4 w-4 text-blue-600" />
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
            <Sparkles className="mx-auto h-12 w-12 text-gray-300" />
            <p className="mt-2 text-sm">No condition history yet</p>
            <p className="text-xs">Track condition changes over time to monitor degradation</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

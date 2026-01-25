'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { BatteryLow, BatteryWarning, X, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { logError } from '@/lib/error-logger';

/**
 * PROMPT-004: Tracker Battery Alert Component
 *
 * Displays inline battery alerts for trackers linked to items/containers.
 * Shows battery level, linked entity, and battery replacement link.
 */

interface TrackerBatteryAlertProps {
  trackerId: string;
  trackerName: string;
  batteryLevel: number | null;
  batteryStatus: string;
  batteryReplacementUrl: string | null;
  linkedItemName?: string | null;
  linkedContainerName?: string | null;
  onDismiss?: () => void;
  className?: string;
}

export function TrackerBatteryAlert({
  trackerId,
  trackerName,
  batteryLevel,
  batteryStatus,
  batteryReplacementUrl,
  linkedItemName,
  linkedContainerName,
  onDismiss,
  className,
}: TrackerBatteryAlertProps) {
  const [dismissed, setDismissed] = React.useState(false);
  const [isProcessing, setIsProcessing] = React.useState(false);

  const handleDismiss = async () => {
    setIsProcessing(true);
    try {
      const response = await fetch('/api/trackers/battery/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackerId }),
      });

      if (response.ok) {
        setDismissed(true);
        toast.success('Alert dismissed', {
          description: "We'll remind you again in 7 days if battery is still low",
        });
        onDismiss?.();
      } else {
        const error = await response.json();
        toast.error('Failed to dismiss alert', {
          description: error.error || 'An error occurred',
        });
      }
    } catch (error) {
      logError(error, {
        componentName: 'TrackerBatteryAlert',
        userAction: 'dismiss',
        metadata: { trackerId },
      });
      toast.error('Failed to dismiss alert');
    } finally {
      setIsProcessing(false);
    }
  };

  if (dismissed) {
    return null;
  }

  // Determine severity based on battery status/level
  const isCritical = batteryStatus === 'critical' || (batteryLevel !== null && batteryLevel < 10);
  const Icon = isCritical ? BatteryWarning : BatteryLow;

  // Build linked entity text
  const linkedTo = linkedItemName
    ? `on ${linkedItemName}`
    : linkedContainerName
      ? `on ${linkedContainerName}`
      : '';

  return (
    <div
      role="alert"
      aria-label={`Low battery alert for ${trackerName}`}
      className={cn(
        'rounded-lg p-3 border',
        isCritical
          ? 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/30'
          : 'border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div
            className={cn(
              'p-1.5 rounded-full shrink-0',
              isCritical
                ? 'bg-red-100 text-red-600 dark:bg-red-900 dark:text-red-400'
                : 'bg-amber-100 text-amber-600 dark:bg-amber-900 dark:text-amber-400'
            )}
            aria-hidden="true"
          >
            <Icon className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-0.5">
              <span className="font-medium text-sm">{trackerName}</span>
              <Badge
                variant="outline"
                className={cn(
                  'text-xs',
                  isCritical
                    ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'
                    : 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300'
                )}
              >
                {batteryLevel !== null ? `${batteryLevel}%` : 'Low'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {isCritical ? 'Battery critically low' : 'Battery low'}
              {linkedTo && ` ${linkedTo}`}. Replace soon.
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleDismiss}
          disabled={isProcessing}
          aria-label="Dismiss alert"
          className="min-h-[32px] min-w-[32px] h-8 w-8 shrink-0"
        >
          <X className="h-3 w-3" />
        </Button>
      </div>

      {batteryReplacementUrl && (
        <div className="mt-2 ml-9">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="min-h-[32px] h-8 text-xs"
          >
            <Link href={batteryReplacementUrl} target="_blank" rel="noopener noreferrer">
              Replace battery guide
              <ExternalLink className="ml-1.5 h-3 w-3" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}

TrackerBatteryAlert.displayName = 'TrackerBatteryAlert';

/**
 * Hook to fetch low battery trackers for display
 */
export function useLowBatteryTrackers() {
  const [trackers, setTrackers] = React.useState<Array<{
    trackerId: string;
    trackerName: string;
    trackerType: string;
    batteryLevel: number | null;
    batteryStatus: string;
    linkedItemId: string | null;
    linkedItemName: string | null;
    linkedContainerId: string | null;
    linkedContainerName: string | null;
    batteryReplacementUrl: string | null;
  }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const fetchTrackers = React.useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/trackers/battery/low');
      if (response.ok) {
        const { data } = await response.json();
        setTrackers(data);
        setError(null);
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Failed to fetch low battery trackers');
      }
    } catch (err) {
      logError(err, {
        componentName: 'useLowBatteryTrackers',
        userAction: 'fetch',
      });
      setError('Failed to fetch low battery trackers');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchTrackers();
  }, [fetchTrackers]);

  return { trackers, loading, error, refetch: fetchTrackers };
}

/**
 * Component to display all low battery tracker alerts
 */
interface LowBatteryTrackersListProps {
  onDismiss?: () => void;
  className?: string;
}

export function LowBatteryTrackersList({ onDismiss, className }: LowBatteryTrackersListProps) {
  const { trackers, loading, refetch } = useLowBatteryTrackers();

  const handleDismiss = () => {
    refetch();
    onDismiss?.();
  };

  if (loading) {
    return null;
  }

  if (trackers.length === 0) {
    return null;
  }

  return (
    <div className={cn('space-y-2', className)}>
      {trackers.map((tracker) => (
        <TrackerBatteryAlert
          key={tracker.trackerId}
          trackerId={tracker.trackerId}
          trackerName={tracker.trackerName}
          batteryLevel={tracker.batteryLevel}
          batteryStatus={tracker.batteryStatus}
          batteryReplacementUrl={tracker.batteryReplacementUrl}
          linkedItemName={tracker.linkedItemName}
          linkedContainerName={tracker.linkedContainerName}
          onDismiss={handleDismiss}
        />
      ))}
    </div>
  );
}

LowBatteryTrackersList.displayName = 'LowBatteryTrackersList';

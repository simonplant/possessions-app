'use client';

import { useState, useEffect, useCallback } from 'react';
import { logError } from '@/lib/error-logger';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  MapPin,
  Building2,
  Package,
  Clock,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Navigation,
  Image as ImageIcon,
} from 'lucide-react';

interface VerificationEvent {
  verifiedAt: string;
  status?: string;
  evidencePhotoUrl: string | null;
  notes: string | null;
}

interface LocationJourneyEntry {
  buildingId: string | null;
  buildingName: string | null;
  locationId: string | null;
  locationName: string | null;
  containerId: string | null;
  containerName: string | null;
  arrivedAt: string;
  departedAt: string | null;
  durationMs: number | null;
  isCurrent: boolean;
  arrivalEventType: string;
  verifications: VerificationEvent[];
}

interface LocationJourneyTimelineProps {
  itemId: string;
}

/**
 * Format duration in a human-readable way
 */
function formatDuration(ms: number | null): string {
  if (ms === null) return 'Unknown';

  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (years > 0) {
    const remainingMonths = Math.floor((days % 365) / 30);
    return remainingMonths > 0 ? `${years}y ${remainingMonths}mo` : `${years}y`;
  }
  if (months > 0) {
    const remainingDays = days % 30;
    return remainingDays > 0 ? `${months}mo ${remainingDays}d` : `${months}mo`;
  }
  if (days > 0) {
    const remainingHours = hours % 24;
    return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
  }
  if (hours > 0) {
    const remainingMinutes = minutes % 60;
    return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return `${minutes}m`;
  }
  return 'Just now';
}

/**
 * Build location display string
 */
function buildLocationDisplay(entry: LocationJourneyEntry): string {
  const parts: string[] = [];

  if (entry.buildingName) {
    parts.push(entry.buildingName);
  }
  if (entry.locationName) {
    parts.push(entry.locationName);
  }
  if (entry.containerName) {
    parts.push(`in ${entry.containerName}`);
  }

  return parts.length > 0 ? parts.join(' → ') : 'Unknown location';
}

/**
 * Get arrival event label
 */
function getArrivalLabel(eventType: string): string {
  switch (eventType) {
    case 'created':
      return 'Created here';
    case 'moved':
      return 'Moved here';
    case 'unpacked':
      return 'Unpacked here';
    case 'returned':
      return 'Returned here';
    default:
      return 'Arrived';
  }
}

export function LocationJourneyTimeline({ itemId }: LocationJourneyTimelineProps) {
  const [journey, setJourney] = useState<LocationJourneyEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedEntries, setExpandedEntries] = useState<Set<number>>(new Set());

  const fetchJourney = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/items/${itemId}/location-history`);
      if (res.ok) {
        const data = await res.json();
        setJourney(data.data || []);
      }
    } catch (error) {
      logError(error, { componentName: 'LocationJourneyTimeline', userAction: 'fetchJourney' });
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    fetchJourney();
  }, [fetchJourney]);

  const toggleEntryExpanded = (index: number) => {
    setExpandedEntries((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  if (loading) {
    return (
      <div className="bg-background shadow rounded-lg mt-6">
        <div className="px-6 py-4 border-b">
          <div className="flex items-center space-x-3">
            <Navigation className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-lg font-medium text-foreground">Location Journey</h2>
          </div>
        </div>
        <div className="px-6 py-4 space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex space-x-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-background shadow rounded-lg mt-6">
      <div className="px-6 py-4 border-b flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center space-x-3">
          <Navigation className="h-5 w-5 text-muted-foreground" />
          <h2 className="text-lg font-medium text-foreground">Location Journey</h2>
          {journey.length > 0 && (
            <Badge variant="secondary" className="text-xs">
              {journey.length} location{journey.length !== 1 ? 's' : ''}
            </Badge>
          )}
        </div>
      </div>

      <div className="px-6 py-4">
        {journey.length > 0 ? (
          <div className="flow-root">
            <ul className="-mb-8">
              {journey.map((entry, idx) => {
                const isExpanded = expandedEntries.has(idx);
                const hasVerifications = entry.verifications.length > 0;
                const locationDisplay = buildLocationDisplay(entry);

                return (
                  <li key={idx}>
                    <div className="relative pb-8">
                      {idx !== journey.length - 1 && (
                        <span
                          className="absolute top-5 left-5 -ml-px h-full w-0.5 bg-border"
                          aria-hidden="true"
                        />
                      )}
                      <div className="relative flex space-x-3">
                        <div>
                          <span
                            className={`h-10 w-10 rounded-full flex items-center justify-center ${
                              entry.isCurrent
                                ? 'bg-green-100 ring-2 ring-green-500'
                                : 'bg-blue-100'
                            }`}
                          >
                            {entry.containerId ? (
                              <Package
                                className={`h-5 w-5 ${
                                  entry.isCurrent ? 'text-green-600' : 'text-blue-600'
                                }`}
                              />
                            ) : entry.locationId ? (
                              <MapPin
                                className={`h-5 w-5 ${
                                  entry.isCurrent ? 'text-green-600' : 'text-blue-600'
                                }`}
                              />
                            ) : (
                              <Building2
                                className={`h-5 w-5 ${
                                  entry.isCurrent ? 'text-green-600' : 'text-blue-600'
                                }`}
                              />
                            )}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-foreground">
                                  {locationDisplay}
                                </span>
                                {entry.isCurrent && (
                                  <Badge
                                    variant="secondary"
                                    className="bg-green-100 text-green-800 text-xs"
                                  >
                                    Current
                                  </Badge>
                                )}
                              </div>
                              <div className="mt-1 flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5" />
                                  {formatDuration(entry.durationMs)}
                                </span>
                                <span>
                                  {getArrivalLabel(entry.arrivalEventType)} on{' '}
                                  {new Date(entry.arrivedAt).toLocaleDateString()}
                                </span>
                                {entry.departedAt && (
                                  <span className="text-muted-foreground/70">
                                    → Left {new Date(entry.departedAt).toLocaleDateString()}
                                  </span>
                                )}
                              </div>
                              {hasVerifications && (
                                <div className="mt-2 flex items-center gap-1 text-xs text-green-600">
                                  <CheckCircle className="h-3.5 w-3.5" />
                                  Verified {entry.verifications.length} time
                                  {entry.verifications.length !== 1 ? 's' : ''}
                                </div>
                              )}
                            </div>
                            {hasVerifications && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleEntryExpanded(idx)}
                                className="shrink-0"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </Button>
                            )}
                          </div>

                          {isExpanded && hasVerifications && (
                            <div className="mt-3 p-3 bg-muted rounded-lg text-sm space-y-3">
                              <div className="font-medium text-foreground">Verification History</div>
                              {entry.verifications.map((verification, vIdx) => (
                                <div
                                  key={vIdx}
                                  className="flex items-start gap-2 text-muted-foreground pl-2 border-l-2 border-green-200"
                                >
                                  <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                                  <div className="space-y-1">
                                    <div>
                                      Verified on{' '}
                                      {new Date(verification.verifiedAt).toLocaleString()}
                                      {verification.status && (
                                        <span className="ml-2 text-muted-foreground/70">
                                          ({verification.status})
                                        </span>
                                      )}
                                    </div>
                                    {verification.notes && (
                                      <div className="text-muted-foreground/70">{verification.notes}</div>
                                    )}
                                    {verification.evidencePhotoUrl && (
                                      <a
                                        href={verification.evidencePhotoUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-primary hover:underline"
                                      >
                                        <ImageIcon className="h-3.5 w-3.5" />
                                        View evidence photo
                                      </a>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className="text-center py-6 text-muted-foreground">
            <Navigation className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <p className="mt-2 text-sm">No location history found</p>
            <p className="text-xs mt-1">
              Location history will appear when the item is moved or verified
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

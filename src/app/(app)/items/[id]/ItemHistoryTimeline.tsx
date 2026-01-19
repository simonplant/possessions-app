'use client';

import { useState, useEffect, useCallback } from 'react';
import { logError } from '@/lib/error-logger';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  History,
  Plus,
  ArrowRight,
  Package,
  PackageOpen,
  UserCircle,
  RotateCcw,
  Tag,
  DollarSign,
  XCircle,
  Gift,
  Trash2,
  CheckCircle,
  Search,
  AlertCircle,
  Edit,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  User,
  Bot,
  Zap,
} from 'lucide-react';

interface HistoryEvent {
  id: string;
  itemId: string;
  eventType: string;
  previousState: string | null;
  newState: string | null;
  fromBuildingId: string | null;
  fromLocationId: string | null;
  fromContainerId: string | null;
  toBuildingId: string | null;
  toLocationId: string | null;
  toContainerId: string | null;
  actorId: string | null;
  actorType: string;
  evidencePhotoUrl: string | null;
  metadata: Record<string, unknown> | null;
  notes: string | null;
  createdAt: string;
}

interface HistoryMeta {
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

interface ItemHistoryTimelineProps {
  itemId: string;
}

// Event type configuration for display
const EVENT_CONFIG: Record<
  string,
  {
    label: string;
    icon: React.ElementType;
    color: string;
    bgColor: string;
    description: (event: HistoryEvent) => string;
  }
> = {
  created: {
    label: 'Created',
    icon: Plus,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
    description: (event) => `Item was created${event.newState ? ` with state ${event.newState}` : ''}`,
  },
  moved: {
    label: 'Moved',
    icon: ArrowRight,
    color: 'text-primary',
    bgColor: 'bg-blue-100',
    description: () => 'Item was moved to a new location',
  },
  state_changed: {
    label: 'State Changed',
    icon: Edit,
    color: 'text-purple-600',
    bgColor: 'bg-purple-100',
    description: (event) =>
      `State changed${event.previousState ? ` from ${event.previousState}` : ''}${event.newState ? ` to ${event.newState}` : ''}`,
  },
  packed: {
    label: 'Packed',
    icon: Package,
    color: 'text-amber-600',
    bgColor: 'bg-amber-100',
    description: () => 'Item was packed into a container',
  },
  unpacked: {
    label: 'Unpacked',
    icon: PackageOpen,
    color: 'text-amber-600',
    bgColor: 'bg-amber-100',
    description: () => 'Item was unpacked from a container',
  },
  loaned: {
    label: 'Loaned',
    icon: UserCircle,
    color: 'text-orange-600',
    bgColor: 'bg-orange-100',
    description: (event) => {
      const loanedTo = event.metadata?.loanedTo as string | undefined;
      return loanedTo ? `Item was loaned to ${loanedTo}` : 'Item was loaned out';
    },
  },
  returned: {
    label: 'Returned',
    icon: RotateCcw,
    color: 'text-teal-600',
    bgColor: 'bg-teal-100',
    description: () => 'Item was returned from loan',
  },
  updated: {
    label: 'Updated',
    icon: Edit,
    color: 'text-muted-foreground',
    bgColor: 'bg-muted',
    description: () => 'Item details were updated',
  },
  deleted: {
    label: 'Deleted',
    icon: Trash2,
    color: 'text-destructive',
    bgColor: 'bg-red-100',
    description: () => 'Item was deleted',
  },
  verified: {
    label: 'Verified',
    icon: CheckCircle,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
    description: (event) => {
      const status = event.metadata?.verificationStatus as string | undefined;
      return status ? `Item was verified as ${status}` : 'Item location was verified';
    },
  },
  found: {
    label: 'Found',
    icon: Search,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
    description: () => 'Item was found after being marked as lost',
  },
  lost: {
    label: 'Lost',
    icon: AlertCircle,
    color: 'text-destructive',
    bgColor: 'bg-red-100',
    description: () => 'Item was marked as lost',
  },
  listed: {
    label: 'Listed',
    icon: Tag,
    color: 'text-indigo-600',
    bgColor: 'bg-indigo-100',
    description: (event) => {
      const platform = event.metadata?.platform as string | undefined;
      const price = event.metadata?.askingPrice as number | undefined;
      let desc = 'Item was listed for sale';
      if (platform) desc += ` on ${platform}`;
      if (price) desc += ` for $${price}`;
      return desc;
    },
  },
  sold: {
    label: 'Sold',
    icon: DollarSign,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
    description: (event) => {
      const price = event.metadata?.soldPrice as number | undefined;
      return price ? `Item was sold for $${price}` : 'Item was sold';
    },
  },
  unlisted: {
    label: 'Unlisted',
    icon: XCircle,
    color: 'text-muted-foreground',
    bgColor: 'bg-muted',
    description: () => 'Item was removed from sale',
  },
  donated: {
    label: 'Donated',
    icon: Gift,
    color: 'text-pink-600',
    bgColor: 'bg-pink-100',
    description: (event) => {
      const recipient = event.metadata?.recipient as string | undefined;
      return recipient ? `Item was donated to ${recipient}` : 'Item was donated';
    },
  },
  disposed: {
    label: 'Disposed',
    icon: Trash2,
    color: 'text-muted-foreground',
    bgColor: 'bg-muted',
    description: (event) => {
      const reason = event.metadata?.reason as string | undefined;
      return reason ? `Item was disposed: ${reason}` : 'Item was disposed';
    },
  },
};

// Default config for unknown event types
const DEFAULT_EVENT_CONFIG = {
  label: 'Event',
  icon: History,
  color: 'text-muted-foreground',
  bgColor: 'bg-muted',
  description: (event: HistoryEvent) => `${event.eventType} event occurred`,
};

// Get actor display info
function getActorInfo(event: HistoryEvent) {
  const actorType = event.actorType || 'user';
  switch (actorType) {
    case 'system':
      return { icon: Bot, label: 'System' };
    case 'api':
      return { icon: Zap, label: 'API' };
    default:
      return { icon: User, label: event.actorId ? 'User' : 'Unknown' };
  }
}

// Event type options for filter
const EVENT_TYPE_OPTIONS = [
  { value: 'all', label: 'All Events' },
  { value: 'created', label: 'Created' },
  { value: 'moved', label: 'Moved' },
  { value: 'state_changed', label: 'State Changed' },
  { value: 'packed', label: 'Packed' },
  { value: 'unpacked', label: 'Unpacked' },
  { value: 'loaned', label: 'Loaned' },
  { value: 'returned', label: 'Returned' },
  { value: 'verified', label: 'Verified' },
  { value: 'listed', label: 'Listed' },
  { value: 'sold', label: 'Sold' },
  { value: 'donated', label: 'Donated' },
  { value: 'disposed', label: 'Disposed' },
];

export function ItemHistoryTimeline({ itemId }: ItemHistoryTimelineProps) {
  const [events, setEvents] = useState<HistoryEvent[]>([]);
  const [meta, setMeta] = useState<HistoryMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [expandedEvents, setExpandedEvents] = useState<Set<string>>(new Set());
  const [eventTypeFilter, setEventTypeFilter] = useState<string>('all');

  const fetchHistory = useCallback(
    async (offset = 0, append = false) => {
      try {
        if (append) {
          setLoadingMore(true);
        } else {
          setLoading(true);
        }

        const params = new URLSearchParams({
          limit: '20',
          offset: offset.toString(),
        });

        if (eventTypeFilter !== 'all') {
          params.set('eventTypes', eventTypeFilter);
        }

        const res = await fetch(`/api/items/${itemId}/history?${params}`);
        if (res.ok) {
          const data = await res.json();
          if (append) {
            setEvents((prev) => [...prev, ...data.data]);
          } else {
            setEvents(data.data || []);
          }
          setMeta(data.meta);
        }
      } catch (error) {
        logError(error, { componentName: 'ItemHistoryTimeline', userAction: 'fetchHistory' });
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [itemId, eventTypeFilter]
  );

  useEffect(() => {
    fetchHistory(0, false);
  }, [fetchHistory]);

  const handleLoadMore = () => {
    if (meta && meta.hasMore) {
      fetchHistory(meta.offset + meta.limit, true);
    }
  };

  const toggleEventExpanded = (eventId: string) => {
    setExpandedEvents((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) {
        next.delete(eventId);
      } else {
        next.add(eventId);
      }
      return next;
    });
  };

  const handleFilterChange = (value: string) => {
    setEventTypeFilter(value);
    setEvents([]);
    setMeta(null);
  };

  if (loading) {
    return (
      <div className="bg-background shadow rounded-lg mt-6">
        <div className="px-6 py-4 border-b border-border">
          <div className="flex items-center space-x-3">
            <History className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-lg font-medium text-foreground">History Timeline</h2>
          </div>
        </div>
        <div className="px-6 py-4 space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex space-x-3">
              <Skeleton className="h-8 w-8 rounded-full" />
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
      <div className="px-6 py-4 border-b border-border flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center space-x-3">
          <History className="h-5 w-5 text-muted-foreground" />
          <h2 className="text-lg font-medium text-foreground">History Timeline</h2>
          {meta && (
            <Badge variant="secondary" className="text-xs">
              {meta.total} event{meta.total !== 1 ? 's' : ''}
            </Badge>
          )}
        </div>

        <Select value={eventTypeFilter} onValueChange={handleFilterChange}>
          <SelectTrigger className="w-[180px]" size="sm">
            <SelectValue placeholder="Filter events" />
          </SelectTrigger>
          <SelectContent>
            {EVENT_TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="px-6 py-4">
        {events.length > 0 ? (
          <div className="flow-root">
            <ul className="-mb-8">
              {events.map((event, idx) => {
                const config = EVENT_CONFIG[event.eventType] || DEFAULT_EVENT_CONFIG;
                const IconComponent = config.icon;
                const isExpanded = expandedEvents.has(event.id);
                const hasDetails =
                  event.actorId ||
                  event.evidencePhotoUrl ||
                  event.notes ||
                  (event.metadata && Object.keys(event.metadata).length > 0);
                const actorInfo = getActorInfo(event);
                const ActorIcon = actorInfo.icon;

                return (
                  <li key={event.id}>
                    <div className="relative pb-8">
                      {idx !== events.length - 1 && (
                        <span
                          className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-muted"
                          aria-hidden="true"
                        />
                      )}
                      <div className="relative flex space-x-3">
                        <div>
                          <span
                            className={`h-8 w-8 rounded-full ${config.bgColor} flex items-center justify-center`}
                          >
                            <IconComponent className={`h-4 w-4 ${config.color}`} />
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Badge variant="outline" className="text-xs font-medium">
                                  {config.label}
                                </Badge>
                                <span className="text-xs text-muted-foreground">
                                  {new Date(event.createdAt).toLocaleString()}
                                </span>
                              </div>
                              <p className="mt-1 text-sm text-muted-foreground">
                                {config.description(event)}
                              </p>
                            </div>
                            {hasDetails && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleEventExpanded(event.id)}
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

                          {isExpanded && hasDetails && (
                            <div className="mt-3 p-3 bg-muted rounded-lg text-sm space-y-2">
                              {event.actorId && (
                                <div className="flex items-center gap-2 text-muted-foreground">
                                  <ActorIcon className="h-4 w-4" />
                                  <span>
                                    {actorInfo.label}
                                    {event.actorType !== 'user' && (
                                      <span className="text-xs text-muted-foreground ml-1">
                                        ({event.actorType})
                                      </span>
                                    )}
                                  </span>
                                </div>
                              )}

                              {event.evidencePhotoUrl && (
                                <div className="flex items-center gap-2">
                                  <ImageIcon className="h-4 w-4 text-muted-foreground" />
                                  <a
                                    href={event.evidencePhotoUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-primary hover:underline"
                                  >
                                    View evidence photo
                                  </a>
                                </div>
                              )}

                              {event.notes && (
                                <div className="text-muted-foreground">
                                  <span className="font-medium">Notes:</span> {event.notes}
                                </div>
                              )}

                              {event.metadata && Object.keys(event.metadata).length > 0 && (
                                <details className="text-xs">
                                  <summary className="cursor-pointer text-muted-foreground hover:text-muted-foreground">
                                    View metadata
                                  </summary>
                                  <pre className="mt-2 p-2 bg-background rounded border text-xs overflow-auto">
                                    {JSON.stringify(event.metadata, null, 2)}
                                  </pre>
                                </details>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {meta?.hasMore && (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={handleLoadMore} disabled={loadingMore}>
                  {loadingMore ? 'Loading...' : 'Load more events'}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-6 text-muted-foreground">
            <History className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <p className="mt-2 text-sm">No history events found</p>
            {eventTypeFilter !== 'all' && (
              <p className="text-xs mt-1">
                Try{' '}
                <button
                  onClick={() => handleFilterChange('all')}
                  className="text-primary hover:underline"
                >
                  clearing the filter
                </button>{' '}
                to see all events
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

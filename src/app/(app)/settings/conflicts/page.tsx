'use client';

/**
 * Sync Conflicts Page
 * L2-001: Sync conflict resolution - Handle merge conflicts
 *
 * Shows all unresolved sync conflicts with side-by-side comparison
 * and allows user to choose which version to keep.
 */

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  AlertTriangle,
  Check,
  Clock,
  Smartphone,
  Cloud,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  getSyncService,
  type SyncConflict,
} from '@/services/sync';
import { logError } from '@/lib/error-logger';

/**
 * Format timestamp for display
 */
function formatTimestamp(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

/**
 * Format time ago for relative display
 */
function formatTimeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

// Entity type for display purposes
type DisplayEntityType = 'item' | 'container' | 'location' | 'property' | 'itemHistory';

/**
 * Get display name for entity type
 */
function getEntityTypeLabel(type: DisplayEntityType): string {
  const labels: Record<DisplayEntityType, string> = {
    item: 'Item',
    container: 'Container',
    location: 'Location',
    property: 'Property',
    itemHistory: 'History',
  };
  return labels[type] || type;
}

/**
 * Extract display fields from entity data based on type
 */
function getDisplayFields(entityType: DisplayEntityType): string[] {
  switch (entityType) {
    case 'item':
      return ['name', 'description', 'category', 'state', 'quantity', 'estimatedValue'];
    case 'container':
      return ['name', 'description', 'containerType', 'isSealed'];
    case 'location':
      return ['name', 'description', 'locationType'];
    case 'property':
      return ['name', 'address', 'type'];
    default:
      return ['name', 'description'];
  }
}

/**
 * Format a value for display
 */
function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return value.toLocaleString();
  if (value instanceof Date) return formatTimestamp(value);
  if (typeof value === 'string' && value.length > 100) {
    return value.slice(0, 100) + '...';
  }
  return String(value);
}

/**
 * Check if values differ between versions
 */
function valuesDiffer(local: unknown, cloud: unknown): boolean {
  if (local === cloud) return false;
  if (local === null && cloud === undefined) return false;
  if (local === undefined && cloud === null) return false;
  return JSON.stringify(local) !== JSON.stringify(cloud);
}

interface ConflictComparisonDialogProps {
  conflict: SyncConflict | null;
  isOpen: boolean;
  onClose: () => void;
  onResolve: (conflictId: string, resolution: 'local' | 'cloud') => Promise<void>;
  isResolving: boolean;
}

function ConflictComparisonDialog({
  conflict,
  isOpen,
  onClose,
  onResolve,
  isResolving,
}: ConflictComparisonDialogProps) {
  if (!conflict) return null;

  const displayFields = getDisplayFields(conflict.entityType);
  const entityName =
    (conflict.localVersion.name as string) ||
    (conflict.cloudVersion.name as string) ||
    conflict.entityId.slice(0, 8);

  const handleResolve = async (resolution: 'local' | 'cloud') => {
    await onResolve(conflict.id, resolution);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            Resolve Conflict: {entityName}
          </DialogTitle>
          <DialogDescription>
            This {getEntityTypeLabel(conflict.entityType).toLowerCase()} was modified both on your
            device and in the cloud. Choose which version to keep.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          {/* Version timestamps */}
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Smartphone className="h-4 w-4" />
              <span>Local: {formatTimestamp(conflict.localTimestamp)}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Cloud className="h-4 w-4" />
              <span>Cloud: {formatTimestamp(conflict.cloudTimestamp)}</span>
            </div>
          </div>

          {/* Side-by-side comparison table */}
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/50">
                  <th className="px-4 py-2 text-left font-medium w-1/4">Field</th>
                  <th className="px-4 py-2 text-left font-medium w-[37.5%]">
                    <div className="flex items-center gap-2">
                      <Smartphone className="h-4 w-4" />
                      Local Version
                    </div>
                  </th>
                  <th className="px-4 py-2 text-left font-medium w-[37.5%]">
                    <div className="flex items-center gap-2">
                      <Cloud className="h-4 w-4" />
                      Cloud Version
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {displayFields.map((field) => {
                  const localValue = conflict.localVersion[field];
                  const cloudValue = conflict.cloudVersion[field];
                  const hasDiff = valuesDiffer(localValue, cloudValue);

                  return (
                    <tr
                      key={field}
                      className={hasDiff ? 'bg-amber-50 dark:bg-amber-900/10' : ''}
                    >
                      <td className="px-4 py-2 border-t font-medium capitalize">
                        {field.replace(/([A-Z])/g, ' $1').trim()}
                        {hasDiff && (
                          <Badge variant="outline" className="ml-2 text-xs">
                            Changed
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-2 border-t">
                        <span className={hasDiff ? 'font-medium' : ''}>
                          {formatValue(localValue)}
                        </span>
                      </td>
                      <td className="px-4 py-2 border-t">
                        <span className={hasDiff ? 'font-medium' : ''}>
                          {formatValue(cloudValue)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={onClose} className="min-h-[44px]" disabled={isResolving}>
            Cancel
          </Button>
          <Button
            variant="outline"
            onClick={() => handleResolve('cloud')}
            disabled={isResolving}
            className="min-h-[44px]"
          >
            {isResolving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Cloud className="h-4 w-4 mr-2" />
            )}
            Keep Cloud Version
          </Button>
          <Button
            onClick={() => handleResolve('local')}
            disabled={isResolving}
            className="min-h-[44px]"
          >
            {isResolving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Smartphone className="h-4 w-4 mr-2" />
            )}
            Keep Local Version
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface ConflictCardProps {
  conflict: SyncConflict;
  onCompare: (conflict: SyncConflict) => void;
  onQuickResolve: (conflictId: string, resolution: 'local' | 'cloud') => Promise<void>;
  isResolving: boolean;
}

function ConflictCard({ conflict, onCompare, onQuickResolve, isResolving }: ConflictCardProps) {
  const [expanded, setExpanded] = useState(false);

  const entityName =
    (conflict.localVersion.name as string) ||
    (conflict.cloudVersion.name as string) ||
    conflict.entityId.slice(0, 8);

  const displayFields = getDisplayFields(conflict.entityType);
  const changedFields = displayFields.filter((field) =>
    valuesDiffer(conflict.localVersion[field], conflict.cloudVersion[field])
  );

  return (
    <Card className="border-amber-200 dark:border-amber-800">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{getEntityTypeLabel(conflict.entityType)}</Badge>
              <CardTitle className="text-base truncate">{entityName}</CardTitle>
            </div>
            <CardDescription className="mt-1 flex items-center gap-4">
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {formatTimeAgo(conflict.localTimestamp)}
              </span>
              <span className="text-xs">
                {changedFields.length} field{changedFields.length !== 1 ? 's' : ''} differ
              </span>
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(!expanded)}
            className="min-h-[44px] min-w-[44px]"
            aria-label={expanded ? 'Collapse details' : 'Expand details'}
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>
      </CardHeader>

      {expanded && (
        <CardContent className="pt-0">
          {/* Quick diff summary */}
          <div className="mb-4 p-3 rounded-lg bg-muted/50">
            <p className="text-sm font-medium mb-2">Changes:</p>
            <ul className="text-sm text-muted-foreground space-y-1">
              {changedFields.map((field) => (
                <li key={field} className="flex items-center gap-2">
                  <span className="w-24 capitalize font-medium">
                    {field.replace(/([A-Z])/g, ' $1').trim()}:
                  </span>
                  <span className="text-xs">
                    Local: &quot;{formatValue(conflict.localVersion[field])}&quot;
                  </span>
                  <span className="text-muted-foreground">→</span>
                  <span className="text-xs">
                    Cloud: &quot;{formatValue(conflict.cloudVersion[field])}&quot;
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      )}

      <CardContent className={expanded ? 'pt-0' : ''}>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onCompare(conflict)}
            className="min-h-[44px]"
          >
            Compare Versions
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onQuickResolve(conflict.id, 'local')}
            disabled={isResolving}
            className="min-h-[44px]"
          >
            <Smartphone className="h-4 w-4 mr-1" />
            Keep Local
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onQuickResolve(conflict.id, 'cloud')}
            disabled={isResolving}
            className="min-h-[44px]"
          >
            <Cloud className="h-4 w-4 mr-1" />
            Keep Cloud
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function SyncConflictsPage() {
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedConflict, setSelectedConflict] = useState<SyncConflict | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const [resolvedCount, setResolvedCount] = useState(0);

  // Load conflicts
  const loadConflicts = useCallback(() => {
    try {
      const syncService = getSyncService();
      const unresolvedConflicts = syncService.getUnresolvedConflicts();
      setConflicts(unresolvedConflicts);
    } catch (err) {
      logError(err, { route: '/settings/conflicts', userAction: 'loadConflicts' });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConflicts();

    // Subscribe to sync status changes
    const syncService = getSyncService();
    const unsubscribe = syncService.onStatusChange(() => {
      loadConflicts();
    });

    return () => {
      unsubscribe();
    };
  }, [loadConflicts]);

  // Resolve a conflict
  const handleResolve = useCallback(
    async (conflictId: string, resolution: 'local' | 'cloud') => {
      setIsResolving(true);
      try {
        const syncService = getSyncService();
        const result = await syncService.resolveConflict(conflictId, resolution);

        if (result.success) {
          setResolvedCount((prev) => prev + 1);
          loadConflicts();
        } else {
          logError(new Error(result.error || 'Failed to resolve conflict'), {
            route: '/settings/conflicts',
            userAction: 'resolveConflict',
            metadata: { conflictId, resolution },
          });
        }
      } catch (err) {
        logError(err, {
          route: '/settings/conflicts',
          userAction: 'resolveConflict',
          metadata: { conflictId, resolution },
        });
      } finally {
        setIsResolving(false);
      }
    },
    [loadConflicts]
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="min-h-[44px] min-w-[44px] -ml-2"
          aria-label="Back to settings"
        >
          <Link href="/settings">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">Sync Conflicts</h1>
            {conflicts.length > 0 && (
              <Badge variant="destructive">{conflicts.length}</Badge>
            )}
          </div>
          <p className="text-muted-foreground">
            Review and resolve conflicting changes between your device and the cloud
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadConflicts}
          className="min-h-[44px]"
          aria-label="Refresh conflicts list"
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      {/* Success message when conflicts resolved */}
      {resolvedCount > 0 && conflicts.length === 0 && (
        <Card className="border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/10">
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              <Check className="h-5 w-5 text-green-600 dark:text-green-400" />
              <p className="text-green-800 dark:text-green-200">
                All conflicts have been resolved! Your data is now synchronized.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <span className="ml-3 text-muted-foreground">Loading conflicts...</span>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && conflicts.length === 0 && resolvedCount === 0 && (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center">
            <Check className="h-12 w-12 mx-auto text-green-500 mb-4" />
            <h2 className="text-xl font-semibold mb-2">No Conflicts</h2>
            <p className="text-muted-foreground max-w-md mx-auto">
              Your local data and cloud data are in sync. No action is needed.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Conflicts list */}
      {!isLoading && conflicts.length > 0 && (
        <div className="space-y-4">
          {/* Info banner */}
          <Card className="bg-amber-50 dark:bg-amber-900/10 border-amber-200 dark:border-amber-800">
            <CardContent className="py-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-amber-800 dark:text-amber-200">
                    {conflicts.length} conflict{conflicts.length !== 1 ? 's' : ''} found
                  </p>
                  <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                    These items were modified both on your device and in the cloud while you were
                    offline. Please review each conflict and choose which version to keep.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Conflict cards */}
          {conflicts.map((conflict) => (
            <ConflictCard
              key={conflict.id}
              conflict={conflict}
              onCompare={setSelectedConflict}
              onQuickResolve={handleResolve}
              isResolving={isResolving}
            />
          ))}
        </div>
      )}

      {/* Help text */}
      <Card className="border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-sm">How conflicts happen</p>
              <p className="text-sm text-muted-foreground mt-1">
                Sync conflicts occur when the same item is edited on multiple devices before syncing,
                or when you make changes while offline that differ from changes made by another user
                in your household. Your verified data is never overwritten without your explicit
                choice.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Comparison dialog */}
      <ConflictComparisonDialog
        conflict={selectedConflict}
        isOpen={selectedConflict !== null}
        onClose={() => setSelectedConflict(null)}
        onResolve={handleResolve}
        isResolving={isResolving}
      />
    </div>
  );
}

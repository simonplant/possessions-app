'use client';

import { logError } from '@/lib/error-logger';
import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Truck,
  Key,
  Zap,
  Package,
  ClipboardList,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

type ChecklistItemType =
  | 'essentials_box'
  | 'utility_shutoff'
  | 'key_handoff'
  | 'loading_priority'
  | 'task';

type ChecklistItemPriority = 'critical' | 'high' | 'medium' | 'low';

type ChecklistItem = {
  id: string;
  type: ChecklistItemType;
  title: string;
  description?: string;
  priority: ChecklistItemPriority;
  loadingOrder?: number;
  isCompleted: boolean;
  completedAt?: string;
  containerId?: string;
  containerName?: string;
  taskId?: string;
};

type ChecklistData = {
  projectId: string;
  projectName: string;
  moveDate?: string;
  isMoveDay: boolean;
  items: ChecklistItem[];
  completedCount: number;
  totalCount: number;
  progress: number;
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasMore: boolean;
  };
};

const itemTypeIcons: Record<ChecklistItemType, React.ReactNode> = {
  essentials_box: <Package className="w-5 h-5" />,
  utility_shutoff: <Zap className="w-5 h-5" />,
  key_handoff: <Key className="w-5 h-5" />,
  loading_priority: <Truck className="w-5 h-5" />,
  task: <ClipboardList className="w-5 h-5" />,
};

const priorityColors: Record<ChecklistItemPriority, { bg: string; text: string; border: string }> = {
  critical: { bg: 'bg-red-50', text: 'text-red-800', border: 'border-red-200' },
  high: { bg: 'bg-orange-50', text: 'text-orange-800', border: 'border-orange-200' },
  medium: { bg: 'bg-yellow-50', text: 'text-yellow-800', border: 'border-yellow-200' },
  low: { bg: 'bg-muted', text: 'text-muted-foreground', border: 'border-border' },
};

export default function MoveDayChecklistPage() {
  const params = useParams();
  const router = useRouter();
  const [checklist, setChecklist] = useState<ChecklistData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingItem, setUpdatingItem] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const loadChecklist = useCallback(
    async (pageNum: number = 1) => {
      try {
        setLoading(true);
        const response = await fetch(`/api/moves/${params.id}/checklist?page=${pageNum}&limit=50`);
        if (!response.ok) {
          if (response.status === 404) {
            setError('Project not found');
            return;
          }
          throw new Error('Failed to load checklist');
        }
        const data = await response.json();
        setChecklist(data.data);
        setPage(pageNum);
      } catch (err) {
        setError('Failed to load move day checklist');
        logError(err, { route: '/moves/[id]/move-day' });
      } finally {
        setLoading(false);
      }
    },
    [params.id]
  );

  useEffect(() => {
    loadChecklist(1);
  }, [loadChecklist]);

  async function toggleItem(itemId: string, currentlyCompleted: boolean) {
    if (updatingItem) return;

    setUpdatingItem(itemId);
    try {
      const response = await fetch(`/api/moves/${params.id}/checklist/${itemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isCompleted: !currentlyCompleted }),
      });

      if (!response.ok) throw new Error('Failed to update item');

      // Optimistically update the UI
      setChecklist((prev) => {
        if (!prev) return prev;

        const updatedItems = prev.items.map((item) =>
          item.id === itemId ? { ...item, isCompleted: !currentlyCompleted } : item
        );

        const completedCount = updatedItems.filter((i) => i.isCompleted).length;

        return {
          ...prev,
          items: updatedItems,
          completedCount,
          progress: Math.round((completedCount / prev.totalCount) * 100),
        };
      });
    } catch (err) {
      logError(err, { route: '/moves/[id]/move-day', userAction: 'toggleItem' });
      // Reload to get accurate state
      loadChecklist(page);
    } finally {
      setUpdatingItem(null);
    }
  }

  if (loading && !checklist) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-muted-foreground">Loading checklist...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-muted flex flex-col items-center justify-center gap-4">
        <div className="text-destructive">{error}</div>
        <button
          onClick={() => router.push('/moves')}
          className="text-primary hover:underline"
        >
          Back to moves
        </button>
      </div>
    );
  }

  if (!checklist) {
    return null;
  }

  // Group items by type for display
  const itemsByType = checklist.items.reduce(
    (acc, item) => {
      if (!acc[item.type]) acc[item.type] = [];
      acc[item.type].push(item);
      return acc;
    },
    {} as Record<ChecklistItemType, ChecklistItem[]>
  );

  const typeOrder: ChecklistItemType[] = [
    'essentials_box',
    'utility_shutoff',
    'key_handoff',
    'loading_priority',
    'task',
  ];

  const typeLabels: Record<ChecklistItemType, string> = {
    essentials_box: 'Essentials Box',
    utility_shutoff: 'Utilities',
    key_handoff: 'Keys & Access',
    loading_priority: 'Loading Order',
    task: 'Other Tasks',
  };

  return (
    <div className="min-h-screen bg-muted">
      {/* Header */}
      <div className="bg-background border-b border-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4 mb-4">
            <Link
              href={`/moves/${params.id}`}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-foreground">Move Day Checklist</h1>
              <p className="text-sm text-muted-foreground mt-1">{checklist.projectName}</p>
            </div>

            <button
              onClick={() => loadChecklist(page)}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
              title="Refresh checklist"
            >
              <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Move Day Alert */}
          {checklist.isMoveDay && (
            <div className="flex items-center gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg mb-4">
              <AlertTriangle className="w-6 h-6 text-amber-600 flex-shrink-0" />
              <div>
                <p className="font-semibold text-amber-800">Today is move day!</p>
                <p className="text-sm text-amber-700">
                  Make sure to complete all critical items before leaving.
                </p>
              </div>
            </div>
          )}

          {/* Progress Bar */}
          <div className="mt-4">
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-muted-foreground font-medium">
                {checklist.completedCount} of {checklist.totalCount} completed
              </span>
              <span className="text-foreground font-bold">{checklist.progress}%</span>
            </div>
            <div className="w-full bg-muted rounded-full h-3">
              <div
                className="bg-green-600 h-3 rounded-full transition-all duration-300"
                style={{ width: `${checklist.progress}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {checklist.items.length === 0 ? (
          <div className="bg-background rounded-lg border border-border p-12 text-center">
            <ClipboardList className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-foreground mb-2">No checklist items</h2>
            <p className="text-muted-foreground">
              This project doesn&apos;t have any move day checklist items yet.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {typeOrder.map((type) => {
              const items = itemsByType[type];
              if (!items || items.length === 0) return null;

              return (
                <div key={type} className="bg-background rounded-lg border border-border overflow-hidden">
                  <div className="px-6 py-4 bg-muted border-b border-border">
                    <div className="flex items-center gap-3">
                      <span className="text-muted-foreground">{itemTypeIcons[type]}</span>
                      <h2 className="text-lg font-semibold text-foreground">{typeLabels[type]}</h2>
                      <span className="text-sm text-muted-foreground">
                        ({items.filter((i) => i.isCompleted).length}/{items.length})
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-gray-100">
                    {items.map((item) => {
                      const colors = priorityColors[item.priority];
                      const isUpdating = updatingItem === item.id;

                      return (
                        <div
                          key={item.id}
                          className={`flex items-start gap-4 p-4 transition-colors ${
                            item.isCompleted ? 'bg-green-50' : 'hover:bg-muted'
                          }`}
                        >
                          <button
                            onClick={() => toggleItem(item.id, item.isCompleted)}
                            disabled={isUpdating}
                            className="mt-0.5 flex-shrink-0 disabled:opacity-50"
                          >
                            {item.isCompleted ? (
                              <CheckCircle2 className="w-6 h-6 text-green-600" />
                            ) : (
                              <Circle
                                className={`w-6 h-6 ${
                                  item.priority === 'critical'
                                    ? 'text-red-400 hover:text-destructive'
                                    : 'text-muted-foreground hover:text-muted-foreground'
                                }`}
                              />
                            )}
                          </button>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`font-medium ${
                                  item.isCompleted ? 'text-muted-foreground line-through' : 'text-foreground'
                                }`}
                              >
                                {item.title}
                              </span>
                              {item.loadingOrder && (
                                <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full">
                                  #{item.loadingOrder}
                                </span>
                              )}
                              <span
                                className={`text-xs px-2 py-0.5 rounded-full ${colors.bg} ${colors.text}`}
                              >
                                {item.priority}
                              </span>
                            </div>
                            {item.description && (
                              <p
                                className={`text-sm mt-1 ${
                                  item.isCompleted ? 'text-muted-foreground' : 'text-muted-foreground'
                                }`}
                              >
                                {item.description}
                              </p>
                            )}
                            {item.containerName && (
                              <Link
                                href={`/containers/${item.containerId}`}
                                className="text-sm text-primary hover:underline mt-1 inline-block"
                              >
                                View container →
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {checklist.pagination.totalPages > 1 && (
          <div className="flex items-center justify-center gap-4 mt-8">
            <button
              onClick={() => loadChecklist(page - 1)}
              disabled={page === 1 || loading}
              className="flex items-center gap-1 px-4 py-2 text-muted-foreground bg-background border border-border rounded-lg hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            <span className="text-sm text-muted-foreground">
              Page {checklist.pagination.page} of {checklist.pagination.totalPages}
            </span>
            <button
              onClick={() => loadChecklist(page + 1)}
              disabled={!checklist.pagination.hasMore || loading}
              className="flex items-center gap-1 px-4 py-2 text-muted-foreground bg-background border border-border rounded-lg hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

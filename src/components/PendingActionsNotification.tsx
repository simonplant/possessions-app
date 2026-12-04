'use client';

import { useState, useEffect } from 'react';
import { useNow } from '@/hooks/useNow';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Bot,
  Plus,
  ArrowRight,
  MapPin,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { logError } from '@/lib/error-logger';

interface PendingAction {
  id: string;
  actionType: 'ADD_ITEM' | 'MOVE_ITEM';
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'EXPIRED';
  data: {
    name?: string;
    itemName?: string;
    category?: string;
    toLocationId?: string;
    reason?: string;
  };
  agentMessage: string | null;
  createdAt: string;
  expiresAt: string;
}

interface PendingActionsNotificationProps {
  initialActions?: PendingAction[];
  showTitle?: boolean;
  maxDisplay?: number;
  onActionHandled?: () => void;
}

export function PendingActionsNotification({
  initialActions,
  showTitle = true,
  maxDisplay = 3,
  onActionHandled,
}: PendingActionsNotificationProps) {
  const now = useNow();
  const [actions, setActions] = useState<PendingAction[]>(initialActions || []);
  const [isLoading, setIsLoading] = useState(!initialActions);
  const [processing, setProcessing] = useState<string | null>(null);

  const fetchPendingActions = async () => {
    try {
      const response = await fetch('/api/pending-actions');
      if (response.ok) {
        const { data } = await response.json();
        setActions(data);
      }
    } catch (error) {
      logError(error, {
        componentName: 'PendingActionsNotification',
        userAction: 'fetchPendingActions',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!initialActions) {
      fetchPendingActions();
    }
  }, [initialActions]);

  const handleConfirm = async (actionId: string) => {
    setProcessing(actionId);
    try {
      const response = await fetch(`/api/pending-actions/${actionId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (response.ok) {
        const result = await response.json();
        toast.success('Action confirmed', {
          description: result.message,
        });
        setActions((prev) => prev.filter((a) => a.id !== actionId));
        onActionHandled?.();
      } else {
        const error = await response.json();
        toast.error('Failed to confirm', {
          description: error.error || 'An error occurred',
        });
      }
    } catch {
      toast.error('Failed to confirm action');
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (actionId: string) => {
    setProcessing(actionId);
    try {
      const response = await fetch(`/api/pending-actions/${actionId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (response.ok) {
        toast.success('Action rejected');
        setActions((prev) => prev.filter((a) => a.id !== actionId));
        onActionHandled?.();
      } else {
        const error = await response.json();
        toast.error('Failed to reject', {
          description: error.error || 'An error occurred',
        });
      }
    } catch {
      toast.error('Failed to reject action');
    } finally {
      setProcessing(null);
    }
  };

  const getTimeRemaining = (expiresAt: string) => {
    const diff = new Date(expiresAt).getTime() - now;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) return `${hours}h ${minutes}m remaining`;
    return `${minutes}m remaining`;
  };

  const getActionIcon = (type: string) => {
    switch (type) {
      case 'ADD_ITEM':
        return <Plus className="h-4 w-4" aria-hidden="true" />;
      case 'MOVE_ITEM':
        return <MapPin className="h-4 w-4" aria-hidden="true" />;
      default:
        return <AlertCircle className="h-4 w-4" aria-hidden="true" />;
    }
  };

  const getActionLabel = (type: string) => {
    switch (type) {
      case 'ADD_ITEM':
        return 'Add Item';
      case 'MOVE_ITEM':
        return 'Move Item';
      default:
        return 'Unknown Action';
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center gap-2 pb-2">
          <Bot className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm font-medium">Agent Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-20 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (actions.length === 0) {
    return null;
  }

  const displayActions = actions.slice(0, maxDisplay);
  const hasMore = actions.length > maxDisplay;

  return (
    <Card className="border-primary/20 bg-primary/5">
      {showTitle && (
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle className="text-sm font-medium">Agent Actions</CardTitle>
            <Badge variant="secondary" className="text-xs">
              {actions.length} pending
            </Badge>
          </div>
          {hasMore && (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/pending-actions">
                View all
                <ArrowRight className="ml-2 h-3 w-3" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </CardHeader>
      )}
      <CardContent className="space-y-3">
        {displayActions.map((action) => (
          <div key={action.id} className="bg-background rounded-lg p-3 border" role="listitem">
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="gap-1">
                  {getActionIcon(action.actionType)}
                  {getActionLabel(action.actionType)}
                </Badge>
              </div>
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {getTimeRemaining(action.expiresAt)}
              </div>
            </div>

            <p className="text-sm mb-2">
              {action.agentMessage ||
                (action.actionType === 'ADD_ITEM'
                  ? `Add "${action.data.name}"`
                  : `Move "${action.data.itemName}"`)}
            </p>

            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => handleConfirm(action.id)}
                disabled={processing === action.id}
                className="min-h-[36px]"
                aria-label={`Confirm action: ${action.agentMessage || 'pending action'}`}
              >
                <CheckCircle className="h-3 w-3 mr-1" aria-hidden="true" />
                {processing === action.id ? 'Processing...' : 'Confirm'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleReject(action.id)}
                disabled={processing === action.id}
                className="min-h-[36px]"
                aria-label={`Reject action: ${action.agentMessage || 'pending action'}`}
              >
                <XCircle className="h-3 w-3 mr-1" aria-hidden="true" />
                Reject
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

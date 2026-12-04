'use client';

import { useState } from 'react';
import { useNow } from '@/hooks/useNow';
import { useRouter } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Bot, Plus, MapPin, Clock, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';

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
  userFeedback: string | null;
  resultResourceId: string | null;
  createdAt: string | Date;
  expiresAt: string | Date;
  confirmedAt: string | Date | null;
  rejectedAt: string | Date | null;
}

interface PendingActionsListProps {
  initialActions: PendingAction[];
}

export function PendingActionsList({ initialActions }: PendingActionsListProps) {
  const router = useRouter();
  const now = useNow();
  const [actions] = useState<PendingAction[]>(initialActions);
  const [processing, setProcessing] = useState<string | null>(null);

  const pendingActions = actions.filter((a) => a.status === 'PENDING');
  const historyActions = actions.filter((a) => a.status !== 'PENDING');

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
        // Refresh the page to get updated data
        router.refresh();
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
        router.refresh();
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

  const getTimeRemaining = (expiresAt: string | Date) => {
    const expireDate = typeof expiresAt === 'string' ? new Date(expiresAt) : expiresAt;
    const diff = expireDate.getTime() - now;
    if (diff <= 0) return 'Expired';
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
        return 'Unknown';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return (
          <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
            <Clock className="h-3 w-3 mr-1" aria-hidden="true" />
            Pending
          </Badge>
        );
      case 'CONFIRMED':
        return (
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
            <CheckCircle className="h-3 w-3 mr-1" aria-hidden="true" />
            Confirmed
          </Badge>
        );
      case 'REJECTED':
        return (
          <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
            <XCircle className="h-3 w-3 mr-1" aria-hidden="true" />
            Rejected
          </Badge>
        );
      case 'EXPIRED':
        return (
          <Badge variant="outline" className="bg-muted text-muted-foreground border-border">
            <Clock className="h-3 w-3 mr-1" aria-hidden="true" />
            Expired
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const renderActionCard = (action: PendingAction, showActions = true) => (
    <Card key={action.id} className="overflow-hidden">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <Badge variant="secondary" className="gap-1">
                {getActionIcon(action.actionType)}
                {getActionLabel(action.actionType)}
              </Badge>
              {getStatusBadge(action.status)}
            </div>

            <p className="text-sm font-medium mb-1">
              {action.agentMessage ||
                (action.actionType === 'ADD_ITEM'
                  ? `Add "${action.data.name}"`
                  : `Move "${action.data.itemName}"`)}
            </p>

            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span>
                Created {formatDistanceToNow(new Date(action.createdAt), { addSuffix: true })}
              </span>
              {action.status === 'PENDING' && (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {getTimeRemaining(action.expiresAt)}
                  </span>
                </>
              )}
            </div>
          </div>

          {showActions && action.status === 'PENDING' && (
            <div className="flex gap-2 flex-shrink-0">
              <Button
                size="sm"
                onClick={() => handleConfirm(action.id)}
                disabled={processing === action.id}
                className="min-h-[36px]"
                aria-label="Confirm this action"
              >
                <CheckCircle className="h-3 w-3 mr-1" aria-hidden="true" />
                {processing === action.id ? '...' : 'Confirm'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleReject(action.id)}
                disabled={processing === action.id}
                className="min-h-[36px]"
                aria-label="Reject this action"
              >
                <XCircle className="h-3 w-3 mr-1" aria-hidden="true" />
                Reject
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );

  if (actions.length === 0) {
    return (
      <Card className="p-12">
        <div className="text-center" role="status" aria-label="No pending actions">
          <Bot className="h-12 w-12 mx-auto text-muted-foreground mb-4" aria-hidden="true" />
          <h3 className="text-lg font-semibold mb-2">No agent actions</h3>
          <p className="text-muted-foreground">
            When AI agents request to modify your inventory, their requests will appear here for
            your approval.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Tabs defaultValue="pending" className="space-y-4">
      <TabsList>
        <TabsTrigger value="pending" className="min-h-[44px]">
          Pending ({pendingActions.length})
        </TabsTrigger>
        <TabsTrigger value="history" className="min-h-[44px]">
          History ({historyActions.length})
        </TabsTrigger>
      </TabsList>

      <TabsContent value="pending" className="space-y-3">
        {pendingActions.length === 0 ? (
          <Card className="p-8">
            <div className="text-center" role="status">
              <CheckCircle className="h-10 w-10 mx-auto text-green-500 mb-3" aria-hidden="true" />
              <h3 className="text-lg font-semibold mb-1">All caught up!</h3>
              <p className="text-muted-foreground">No pending actions to review.</p>
            </div>
          </Card>
        ) : (
          pendingActions.map((action) => renderActionCard(action, true))
        )}
      </TabsContent>

      <TabsContent value="history" className="space-y-3">
        {historyActions.length === 0 ? (
          <Card className="p-8">
            <div className="text-center" role="status">
              <Clock className="h-10 w-10 mx-auto text-muted-foreground mb-3" aria-hidden="true" />
              <h3 className="text-lg font-semibold mb-1">No history yet</h3>
              <p className="text-muted-foreground">
                Confirmed and rejected actions will appear here.
              </p>
            </div>
          </Card>
        ) : (
          historyActions.map((action) => renderActionCard(action, false))
        )}
      </TabsContent>
    </Tabs>
  );
}

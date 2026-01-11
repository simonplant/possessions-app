import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { PendingActionService } from '@/services/pending-action';
import { PendingActionsList } from './PendingActionsList';
import { Bot, CheckCircle, XCircle, Clock } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export default async function PendingActionsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const pendingActionService = new PendingActionService(db);

  // Expire any past-due actions first
  await pendingActionService.expirePendingActions();

  // Get all actions for display (including history)
  const allActions = await pendingActionService.getAll(session.user.id, 100);

  // Calculate stats
  const pendingCount = allActions.filter((a) => a.status === 'PENDING').length;
  const confirmedCount = allActions.filter((a) => a.status === 'CONFIRMED').length;
  const rejectedCount = allActions.filter((a) => a.status === 'REJECTED').length;
  const expiredCount = allActions.filter((a) => a.status === 'EXPIRED').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <Bot className="h-6 w-6 text-primary" aria-hidden="true" />
          <h1 className="text-3xl font-bold tracking-tight">Agent Actions</h1>
        </div>
        <p className="text-muted-foreground">
          Review and manage actions requested by AI agents via MCP
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card aria-label={`${pendingCount} actions pending review`}>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold">{pendingCount}</div>
                <div className="text-sm text-muted-foreground">Pending</div>
              </div>
              <Clock className="h-8 w-8 text-yellow-500" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card aria-label={`${confirmedCount} actions confirmed`}>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold text-green-600">{confirmedCount}</div>
                <div className="text-sm text-muted-foreground">Confirmed</div>
              </div>
              <CheckCircle className="h-8 w-8 text-green-500" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card aria-label={`${rejectedCount} actions rejected`}>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold text-red-600">{rejectedCount}</div>
                <div className="text-sm text-muted-foreground">Rejected</div>
              </div>
              <XCircle className="h-8 w-8 text-red-500" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card aria-label={`${expiredCount} actions expired`}>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold text-muted-foreground">{expiredCount}</div>
                <div className="text-sm text-muted-foreground">Expired</div>
              </div>
              <Clock className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Actions List */}
      <PendingActionsList initialActions={allActions} />
    </div>
  );
}

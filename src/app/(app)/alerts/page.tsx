'use client';

import * as React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Bell,
  Clock,
  X,
  ArrowRight,
  ShieldAlert,
  PackageSearch,
  Truck,
  TrendingDown,
  BarChart3,
  BatteryLow,
  Settings,
  CheckCircle,
  RefreshCw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { logError } from '@/lib/error-logger';
import type { AlertType, AlertSeverity, AlertData } from '@/db/schema/alerts';

interface Alert {
  id: string;
  alertType: AlertType;
  severity: AlertSeverity;
  status: string;
  title: string;
  message: string;
  actionUrl: string;
  actionLabel: string | null;
  data: AlertData;
  createdAt: string;
  dismissedAt: string | null;
  snoozedUntil: string | null;
}

const severityStyles = {
  INFO: {
    border: 'border-blue-200 dark:border-blue-800',
    bg: 'bg-blue-50 dark:bg-blue-950/30',
    icon: 'bg-blue-100 dark:bg-blue-900 text-primary dark:text-blue-400',
    badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
  },
  WARNING: {
    border: 'border-amber-200 dark:border-amber-800',
    bg: 'bg-amber-50 dark:bg-amber-950/30',
    icon: 'bg-amber-100 dark:bg-amber-900 text-amber-600 dark:text-amber-400',
    badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300',
  },
  URGENT: {
    border: 'border-red-200 dark:border-red-800',
    bg: 'bg-red-50 dark:bg-red-950/30',
    icon: 'bg-red-100 dark:bg-red-900 text-destructive dark:text-red-400',
    badge: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
  },
};

const alertIcons: Record<AlertType, React.ComponentType<{ className?: string }>> = {
  VERIFICATION: PackageSearch,
  INSURANCE_GAP: ShieldAlert,
  MOVE_PREP: Truck,
  VALUE_DEPRECIATION: TrendingDown,
  DATA_QUALITY: BarChart3,
  TRACKER_BATTERY: BatteryLow,
};

function getAlertTypeBadge(alertType: AlertType): string {
  switch (alertType) {
    case 'VERIFICATION':
      return 'Verify';
    case 'INSURANCE_GAP':
      return 'Insurance';
    case 'MOVE_PREP':
      return 'Move';
    case 'VALUE_DEPRECIATION':
      return 'Value';
    case 'DATA_QUALITY':
      return 'Quality';
    case 'TRACKER_BATTERY':
      return 'Tracker';
    default:
      return 'Alert';
  }
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffHours < 1) {
    return 'Just now';
  } else if (diffHours < 24) {
    return `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
  } else if (diffDays < 7) {
    return `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;
  } else {
    return date.toLocaleDateString();
  }
}

interface AlertItemProps {
  alert: Alert;
  onDismiss: (alertId: string) => Promise<void>;
  onSnooze: (alertId: string) => Promise<void>;
  onAction: (alertId: string) => Promise<void>;
  isProcessing: boolean;
  showStatusBadge?: boolean;
}

const AlertItem = React.memo(function AlertItem({
  alert,
  onDismiss,
  onSnooze,
  onAction,
  isProcessing,
  showStatusBadge = false,
}: AlertItemProps) {
  const styles = severityStyles[alert.severity as keyof typeof severityStyles] || severityStyles.INFO;
  const Icon = alertIcons[alert.alertType as AlertType] || Bell;
  const isActive = alert.status === 'ACTIVE';

  const handleAction = async () => {
    await onAction(alert.id);
  };

  return (
    <div
      role="alert"
      aria-label={alert.title}
      className={cn(
        'rounded-lg p-4 border',
        styles.border,
        styles.bg,
        !isActive && 'opacity-60'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className={cn('p-2 rounded-full shrink-0', styles.icon)} aria-hidden="true">
            <Icon className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="font-medium text-sm truncate">{alert.title}</span>
              <Badge variant="outline" className={cn('text-xs', styles.badge)}>
                {getAlertTypeBadge(alert.alertType as AlertType)}
              </Badge>
              {showStatusBadge && (
                <Badge
                  variant={alert.status === 'ACTIVE' ? 'default' : 'secondary'}
                  className="text-xs"
                >
                  {alert.status.toLowerCase()}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">{alert.message}</p>
            <p className="text-xs text-muted-foreground mt-1">{formatDate(alert.createdAt)}</p>
          </div>
        </div>
        {isActive && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDismiss(alert.id)}
            disabled={isProcessing}
            aria-label="Dismiss alert"
            className="min-h-[36px] min-w-[36px] shrink-0"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {isActive && (
        <div className="flex items-center gap-2 mt-3 ml-11">
          <Button asChild size="sm" className="min-h-[36px]" onClick={handleAction}>
            <Link href={alert.actionUrl}>
              {alert.actionLabel || 'View'}
              <ArrowRight className="ml-2 h-3 w-3" aria-hidden="true" />
            </Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onSnooze(alert.id)}
            disabled={isProcessing}
            className="min-h-[36px]"
            aria-label="Snooze alert for 24 hours"
          >
            <Clock className="h-3 w-3 mr-1" aria-hidden="true" />
            Snooze
          </Button>
        </div>
      )}
    </div>
  );
});

AlertItem.displayName = 'AlertItem';

export default function AlertsPage() {
  const [alerts, setAlerts] = React.useState<Alert[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [processing, setProcessing] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState('active');

  const fetchAlerts = React.useCallback(async (includeAll: boolean) => {
    try {
      setLoading(true);
      const response = await fetch(`/api/alerts?limit=50&all=${includeAll}`);
      if (response.ok) {
        const { data } = await response.json();
        setAlerts(data);
      }
    } catch (error) {
      logError(error, { componentName: 'AlertsPage', userAction: 'fetchAlerts' });
      toast.error('Failed to load alerts');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchAlerts(activeTab === 'all');
  }, [activeTab, fetchAlerts]);

  const handleDismiss = async (alertId: string) => {
    setProcessing(alertId);
    try {
      const response = await fetch(`/api/alerts/${alertId}/dismiss`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (response.ok) {
        setAlerts((prev) =>
          prev.map((a) => (a.id === alertId ? { ...a, status: 'DISMISSED' } : a))
        );
        toast.success('Alert dismissed');
      } else {
        const error = await response.json();
        toast.error('Failed to dismiss alert', {
          description: error.error || 'An error occurred',
        });
      }
    } catch {
      toast.error('Failed to dismiss alert');
    } finally {
      setProcessing(null);
    }
  };

  const handleSnooze = async (alertId: string) => {
    setProcessing(alertId);
    try {
      const response = await fetch(`/api/alerts/${alertId}/snooze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hours: 24 }),
      });

      if (response.ok) {
        setAlerts((prev) =>
          prev.map((a) => (a.id === alertId ? { ...a, status: 'SNOOZED' } : a))
        );
        toast.success('Alert snoozed', {
          description: "We'll remind you again tomorrow",
        });
      } else {
        const error = await response.json();
        toast.error('Failed to snooze alert', {
          description: error.error || 'An error occurred',
        });
      }
    } catch {
      toast.error('Failed to snooze alert');
    } finally {
      setProcessing(null);
    }
  };

  const handleAction = async (alertId: string) => {
    try {
      await fetch(`/api/alerts/${alertId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
    } catch {
      // Silent fail - navigation will happen anyway
    }
  };

  const handleRefresh = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/alerts', {
        method: 'POST',
      });
      if (response.ok) {
        toast.success('Alerts refreshed');
        await fetchAlerts(activeTab === 'all');
      }
    } catch {
      toast.error('Failed to refresh alerts');
    } finally {
      setLoading(false);
    }
  };

  const activeAlerts = alerts.filter((a) => a.status === 'ACTIVE');
  const dismissedAlerts = alerts.filter(
    (a) => a.status === 'DISMISSED' || a.status === 'ACTIONED'
  );
  const snoozedAlerts = alerts.filter((a) => a.status === 'SNOOZED');

  const displayAlerts =
    activeTab === 'active'
      ? activeAlerts
      : activeTab === 'snoozed'
        ? snoozedAlerts
        : dismissedAlerts;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Smart Alerts</h1>
          <p className="text-muted-foreground mt-1">
            Proactive notifications about your inventory
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/settings">
              <Settings className="h-4 w-4 mr-2" />
              Settings
            </Link>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Bell className="h-5 w-5 text-primary" />
              </div>
              <div>
                <div className="text-2xl font-bold">{activeAlerts.length}</div>
                <p className="text-xs text-muted-foreground">Active</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">{snoozedAlerts.length}</div>
                <p className="text-xs text-muted-foreground">Snoozed</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
              </div>
              <div>
                <div className="text-2xl font-bold">{dismissedAlerts.length}</div>
                <p className="text-xs text-muted-foreground">Resolved</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Alerts List */}
      <Card>
        <CardHeader>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="active">
                Active
                {activeAlerts.length > 0 && (
                  <Badge variant="secondary" className="ml-2">
                    {activeAlerts.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="snoozed">
                Snoozed
                {snoozedAlerts.length > 0 && (
                  <Badge variant="secondary" className="ml-2">
                    {snoozedAlerts.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="resolved">
                Resolved
                {dismissedAlerts.length > 0 && (
                  <Badge variant="secondary" className="ml-2">
                    {dismissedAlerts.length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : displayAlerts.length === 0 ? (
            <div className="text-center py-12">
              <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                {activeTab === 'active' ? (
                  <CheckCircle className="h-6 w-6 text-muted-foreground" />
                ) : (
                  <Bell className="h-6 w-6 text-muted-foreground" />
                )}
              </div>
              <h3 className="font-medium text-lg">
                {activeTab === 'active'
                  ? 'All caught up!'
                  : activeTab === 'snoozed'
                    ? 'No snoozed alerts'
                    : 'No resolved alerts yet'}
              </h3>
              <p className="text-muted-foreground text-sm mt-1">
                {activeTab === 'active'
                  ? "You don't have any active alerts right now."
                  : activeTab === 'snoozed'
                    ? 'Snoozed alerts will appear here.'
                    : 'Dismissed and actioned alerts will appear here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {displayAlerts.map((alert) => (
                <AlertItem
                  key={alert.id}
                  alert={alert}
                  onDismiss={handleDismiss}
                  onSnooze={handleSnooze}
                  onAction={handleAction}
                  isProcessing={processing === alert.id}
                  showStatusBadge={activeTab !== 'active'}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Alert Types Info */}
      <Card>
        <CardHeader>
          <CardTitle>Alert Types</CardTitle>
          <CardDescription>
            Smart alerts monitor your inventory and notify you about important events
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-full bg-blue-100 dark:bg-blue-900">
                <PackageSearch className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h4 className="font-medium text-sm">Verification</h4>
                <p className="text-xs text-muted-foreground">
                  Items that haven&apos;t been verified recently
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-full bg-amber-100 dark:bg-amber-900">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
              </div>
              <div>
                <h4 className="font-medium text-sm">Insurance Gaps</h4>
                <p className="text-xs text-muted-foreground">
                  High-value items without insurance coverage
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-full bg-blue-100 dark:bg-blue-900">
                <Truck className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h4 className="font-medium text-sm">Move Prep</h4>
                <p className="text-xs text-muted-foreground">
                  Upcoming move deadlines and tasks
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-full bg-amber-100 dark:bg-amber-900">
                <TrendingDown className="h-4 w-4 text-amber-600" />
              </div>
              <div>
                <h4 className="font-medium text-sm">Value Updates</h4>
                <p className="text-xs text-muted-foreground">
                  Items that may need revaluation
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-full bg-blue-100 dark:bg-blue-900">
                <BarChart3 className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h4 className="font-medium text-sm">Data Quality</h4>
                <p className="text-xs text-muted-foreground">
                  Overall inventory data health alerts
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

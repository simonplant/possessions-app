'use client';

import * as React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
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
}

interface SmartAlertsCardProps {
  initialAlerts?: Alert[];
  showTitle?: boolean;
  maxDisplay?: number;
  onAlertHandled?: () => void;
  className?: string;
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

interface AlertItemProps {
  alert: Alert;
  onDismiss: (alertId: string) => Promise<void>;
  onSnooze: (alertId: string) => Promise<void>;
  onAction: (alertId: string) => Promise<void>;
  isProcessing: boolean;
}

const AlertItem = React.memo(function AlertItem({
  alert,
  onDismiss,
  onSnooze,
  onAction,
  isProcessing,
}: AlertItemProps) {
  const styles = severityStyles[alert.severity as keyof typeof severityStyles] || severityStyles.INFO;
  const Icon = alertIcons[alert.alertType as AlertType] || Bell;

  const handleAction = async () => {
    await onAction(alert.id);
  };

  return (
    <div
      role="alert"
      aria-label={alert.title}
      className={cn('rounded-lg p-4 border', styles.border, styles.bg)}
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
            </div>
            <p className="text-sm text-muted-foreground">{alert.message}</p>
          </div>
        </div>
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
      </div>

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
    </div>
  );
});

AlertItem.displayName = 'AlertItem';

export function SmartAlertsCard({
  initialAlerts,
  showTitle = true,
  maxDisplay = 3,
  onAlertHandled,
  className,
}: SmartAlertsCardProps) {
  const [alerts, setAlerts] = React.useState<Alert[]>(initialAlerts || []);
  const [loading, setLoading] = React.useState(!initialAlerts);
  const [processing, setProcessing] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!initialAlerts) {
      const fetchAlerts = async () => {
        try {
          const response = await fetch('/api/alerts?limit=' + maxDisplay);
          if (response.ok) {
            const { data } = await response.json();
            setAlerts(data);
          }
        } catch (error) {
          logError(error, { componentName: 'SmartAlertsCard', userAction: 'fetchAlerts' });
        } finally {
          setLoading(false);
        }
      };
      fetchAlerts();
    }
  }, [initialAlerts, maxDisplay]);

  const handleDismiss = async (alertId: string) => {
    setProcessing(alertId);
    try {
      const response = await fetch(`/api/alerts/${alertId}/dismiss`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (response.ok) {
        setAlerts((prev) => prev.filter((a) => a.id !== alertId));
        toast.success('Alert dismissed');
        onAlertHandled?.();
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
        setAlerts((prev) => prev.filter((a) => a.id !== alertId));
        toast.success('Alert snoozed', {
          description: "We'll remind you again tomorrow",
        });
        onAlertHandled?.();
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
    // Mark as actioned when user clicks action button
    try {
      await fetch(`/api/alerts/${alertId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      onAlertHandled?.();
    } catch {
      // Silent fail - navigation will happen anyway
    }
  };

  if (loading) {
    return (
      <Card className={className}>
        <CardHeader className="flex flex-row items-center gap-2 pb-2">
          <Bell className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle className="text-sm font-medium">Smart Alerts</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (alerts.length === 0) {
    return null; // Don't show card if no alerts
  }

  const displayAlerts = alerts.slice(0, maxDisplay);
  const hasMore = alerts.length > maxDisplay;

  return (
    <Card className={cn('border-primary/20', className)}>
      {showTitle && (
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle className="text-sm font-medium">Smart Alerts</CardTitle>
            <Badge variant="secondary" className="text-xs">
              {alerts.length} active
            </Badge>
          </div>
          {hasMore && (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/alerts">
                View all
                <ArrowRight className="ml-2 h-3 w-3" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </CardHeader>
      )}
      <CardContent className="space-y-3">
        {displayAlerts.map((alert) => (
          <AlertItem
            key={alert.id}
            alert={alert}
            onDismiss={handleDismiss}
            onSnooze={handleSnooze}
            onAction={handleAction}
            isProcessing={processing === alert.id}
          />
        ))}
      </CardContent>
    </Card>
  );
}

SmartAlertsCard.displayName = 'SmartAlertsCard';

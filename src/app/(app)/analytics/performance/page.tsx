'use client';

import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, AlertTriangle, CheckCircle, Clock, Activity, Zap } from 'lucide-react';
import type {
  PerformanceDashboard,
  MetricStats,
  PerformanceAlert,
  MetricType,
} from '@/services/performance-monitoring';

/**
 * Internal Performance Dashboard
 * PERF-001: Visualizes performance metrics for capture, search, AI, and sync operations
 */
export default function PerformanceDashboardPage() {
  const [dashboard, setDashboard] = useState<PerformanceDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboard = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setRefreshing(true);
    try {
      const response = await fetch('/api/performance');
      if (!response.ok) {
        throw new Error('Failed to fetch performance data');
      }
      const { data } = await response.json();
      setDashboard(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    // Auto-refresh every 30 seconds
    const interval = setInterval(() => fetchDashboard(), 30000);
    return () => clearInterval(interval);
  }, [fetchDashboard]);

  const acknowledgeAlert = async (alertId: string) => {
    try {
      const response = await fetch('/api/performance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alertId }),
      });
      if (response.ok) {
        fetchDashboard();
      }
    } catch {
      // Silently fail - alert will remain unacknowledged
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Performance</h1>
            <p className="mt-2 text-muted-foreground">Loading performance metrics...</p>
          </div>
        </div>
        <div className="animate-pulse space-y-4">
          <div className="h-32 bg-muted rounded-lg" />
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-24 bg-muted rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Performance</h1>
            <p className="mt-2 text-destructive">Error: {error}</p>
          </div>
          <button
            onClick={() => fetchDashboard(true)}
            className="inline-flex items-center px-4 py-2 border border-border text-sm font-medium rounded-md text-muted-foreground bg-background hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Performance</h1>
          <p className="mt-2 text-muted-foreground">Monitor application performance metrics</p>
        </div>
        <button
          onClick={() => fetchDashboard(true)}
          disabled={refreshing}
          className="inline-flex items-center px-4 py-2 border border-border text-sm font-medium rounded-md text-muted-foreground bg-background hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Health Status */}
      <HealthStatusCard health={dashboard.overallHealth} alerts={dashboard.alerts} />

      {/* Alerts */}
      {dashboard.alerts.length > 0 && (
        <AlertsSection alerts={dashboard.alerts} onAcknowledge={acknowledgeAlert} />
      )}

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {dashboard.metrics.map((metric) => (
          <MetricCard
            key={metric.type}
            metric={metric}
            threshold={dashboard.thresholds.find((t) => t.type === metric.type)?.p95ThresholdMs}
          />
        ))}
      </div>

      {/* Last Updated */}
      <div className="text-center text-sm text-muted-foreground">
        Last updated: {new Date(dashboard.lastUpdatedAt).toLocaleTimeString()}
      </div>
    </div>
  );
}

function HealthStatusCard({
  health,
  alerts,
}: {
  health: 'healthy' | 'degraded' | 'critical';
  alerts: PerformanceAlert[];
}) {
  const config = {
    healthy: {
      icon: CheckCircle,
      color: 'text-green-600',
      bg: 'bg-green-100',
      label: 'All Systems Healthy',
      description: 'Performance metrics are within acceptable thresholds',
    },
    degraded: {
      icon: AlertTriangle,
      color: 'text-yellow-600',
      bg: 'bg-yellow-100',
      label: 'Performance Degraded',
      description: `${alerts.length} warning${alerts.length > 1 ? 's' : ''} detected`,
    },
    critical: {
      icon: AlertTriangle,
      color: 'text-destructive',
      bg: 'bg-red-100',
      label: 'Critical Issues',
      description: `${alerts.filter((a) => a.severity === 'critical').length} critical alert${alerts.filter((a) => a.severity === 'critical').length > 1 ? 's' : ''} require attention`,
    },
  };

  const { icon: Icon, color, bg, label, description } = config[health];

  return (
    <div className={`${bg} rounded-lg p-6`}>
      <div className="flex items-center">
        <Icon className={`h-8 w-8 ${color}`} />
        <div className="ml-4">
          <h2 className={`text-xl font-semibold ${color}`}>{label}</h2>
          <p className="text-muted-foreground">{description}</p>
        </div>
      </div>
    </div>
  );
}

function AlertsSection({
  alerts,
  onAcknowledge,
}: {
  alerts: PerformanceAlert[];
  onAcknowledge: (id: string) => void;
}) {
  return (
    <div className="bg-background shadow rounded-lg p-6">
      <h2 className="text-lg font-medium text-foreground mb-4">Active Alerts</h2>
      <div className="space-y-3">
        {alerts.map((alert) => (
          <div
            key={alert.id}
            className={`flex items-center justify-between p-4 rounded-lg ${
              alert.severity === 'critical' ? 'bg-red-50' : 'bg-yellow-50'
            }`}
          >
            <div className="flex items-center">
              <AlertTriangle
                className={`h-5 w-5 ${alert.severity === 'critical' ? 'text-destructive' : 'text-yellow-600'}`}
              />
              <div className="ml-3">
                <p className="font-medium text-foreground">{alert.message}</p>
                <p className="text-sm text-muted-foreground">
                  Triggered {new Date(alert.triggeredAt).toLocaleString()}
                </p>
              </div>
            </div>
            <button
              onClick={() => onAcknowledge(alert.id)}
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Acknowledge
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function MetricCard({ metric, threshold }: { metric: MetricStats; threshold?: number }) {
  const typeConfig: Record<
    MetricType,
    { label: string; icon: typeof Clock; description: string }
  > = {
    capture: {
      label: 'Capture Flow',
      icon: Zap,
      description: 'Camera open to item saved',
    },
    search: {
      label: 'Search',
      icon: Activity,
      description: 'Query response time',
    },
    ai: {
      label: 'AI Recognition',
      icon: Activity,
      description: 'Vision API latency',
    },
    sync_upload: {
      label: 'Sync Upload',
      icon: Clock,
      description: 'Push to cloud time',
    },
    sync_download: {
      label: 'Sync Download',
      icon: Clock,
      description: 'Pull from cloud time',
    },
  };

  const config = typeConfig[metric.type];
  const Icon = config.icon;
  const isOverThreshold = threshold && metric.p95DurationMs > threshold;

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms.toFixed(0)}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  return (
    <div className="bg-background shadow rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center">
          <Icon className="h-5 w-5 text-muted-foreground" />
          <h3 className="ml-2 font-medium text-foreground">{config.label}</h3>
        </div>
        <span className="text-sm text-muted-foreground">{metric.count} samples</span>
      </div>

      <p className="text-sm text-muted-foreground mb-4">{config.description}</p>

      <div className="space-y-3">
        {/* P95 - Primary metric */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">P95</span>
          <span
            className={`text-lg font-semibold ${isOverThreshold ? 'text-destructive' : 'text-foreground'}`}
          >
            {formatDuration(metric.p95DurationMs)}
            {threshold && (
              <span className="text-sm text-muted-foreground ml-1">/ {formatDuration(threshold)}</span>
            )}
          </span>
        </div>

        {/* P50 (Median) */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Median</span>
          <span className="text-sm text-foreground">{formatDuration(metric.p50DurationMs)}</span>
        </div>

        {/* Average */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Average</span>
          <span className="text-sm text-foreground">{formatDuration(metric.avgDurationMs)}</span>
        </div>

        {/* Min/Max */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Range</span>
          <span className="text-sm text-muted-foreground">
            {formatDuration(metric.minDurationMs)} - {formatDuration(metric.maxDurationMs)}
          </span>
        </div>
      </div>

      {/* Progress bar showing P95 vs threshold */}
      {threshold && metric.count > 0 && (
        <div className="mt-4">
          <div className="w-full bg-muted rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all ${
                isOverThreshold ? 'bg-red-500' : 'bg-green-500'
              }`}
              style={{
                width: `${Math.min((metric.p95DurationMs / threshold) * 100, 100)}%`,
              }}
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground text-right">
            {((metric.p95DurationMs / threshold) * 100).toFixed(0)}% of threshold
          </p>
        </div>
      )}
    </div>
  );
}

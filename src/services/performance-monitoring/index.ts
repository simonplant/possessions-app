/**
 * Performance Monitoring Service
 *
 * PERF-001: Track key performance metrics including:
 * - Capture flow timing (camera open to item saved)
 * - Search response times
 * - AI recognition latency
 * - Sync performance (upload/download times)
 *
 * Features:
 * - P95 latency calculations
 * - Threshold-based alerts
 * - In-memory storage with configurable limits
 */

import { logWarning } from '@/lib/error-logger';

/**
 * Metric types tracked by the service
 */
export type MetricType = 'capture' | 'search' | 'ai' | 'sync_upload' | 'sync_download';

/**
 * Individual performance metric entry
 */
export interface PerformanceMetric {
  type: MetricType;
  durationMs: number;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

/**
 * Aggregated statistics for a metric type
 */
export interface MetricStats {
  type: MetricType;
  count: number;
  avgDurationMs: number;
  minDurationMs: number;
  maxDurationMs: number;
  p50DurationMs: number;
  p95DurationMs: number;
  p99DurationMs: number;
  successRate: number;
  lastUpdatedAt: number;
}

/**
 * Performance threshold configuration
 */
export interface PerformanceThreshold {
  type: MetricType;
  p95ThresholdMs: number;
  alertTriggered: boolean;
  lastAlertAt: number | null;
}

/**
 * Alert triggered when threshold is exceeded
 */
export interface PerformanceAlert {
  id: string;
  type: MetricType;
  severity: 'warning' | 'critical';
  message: string;
  currentP95Ms: number;
  thresholdMs: number;
  triggeredAt: number;
  acknowledged: boolean;
}

/**
 * Dashboard summary for all metrics
 */
export interface PerformanceDashboard {
  metrics: MetricStats[];
  alerts: PerformanceAlert[];
  thresholds: PerformanceThreshold[];
  overallHealth: 'healthy' | 'degraded' | 'critical';
  lastUpdatedAt: number;
}

// Default thresholds based on acceptance criteria
const DEFAULT_THRESHOLDS: Record<MetricType, number> = {
  capture: 10000, // 10 seconds (from B1-006)
  search: 200, // 200ms (from SearchService)
  ai: 5000, // 5 seconds for AI recognition
  sync_upload: 3000, // 3 seconds for upload
  sync_download: 3000, // 3 seconds for download
};

// Maximum metrics to store per type (rolling window)
const MAX_METRICS_PER_TYPE = 1000;

// Alert cooldown period (5 minutes)
const ALERT_COOLDOWN_MS = 5 * 60 * 1000;

/**
 * Performance Monitoring Service
 *
 * Singleton service that tracks and aggregates performance metrics
 * across capture, search, AI, and sync operations.
 */
export class PerformanceMonitoringService {
  private metrics: Map<MetricType, PerformanceMetric[]> = new Map();
  private thresholds: Map<MetricType, PerformanceThreshold> = new Map();
  private alerts: PerformanceAlert[] = [];
  private alertIdCounter = 0;

  constructor() {
    this.initializeThresholds();
  }

  /**
   * Initialize default thresholds for all metric types
   */
  private initializeThresholds(): void {
    const metricTypes: MetricType[] = ['capture', 'search', 'ai', 'sync_upload', 'sync_download'];
    for (const type of metricTypes) {
      this.thresholds.set(type, {
        type,
        p95ThresholdMs: DEFAULT_THRESHOLDS[type],
        alertTriggered: false,
        lastAlertAt: null,
      });
      this.metrics.set(type, []);
    }
  }

  /**
   * Record a performance metric
   */
  recordMetric(
    type: MetricType,
    durationMs: number,
    metadata?: Record<string, unknown>
  ): void {
    const metric: PerformanceMetric = {
      type,
      durationMs,
      timestamp: Date.now(),
      metadata,
    };

    const typeMetrics = this.metrics.get(type) || [];
    typeMetrics.push(metric);

    // Maintain rolling window
    if (typeMetrics.length > MAX_METRICS_PER_TYPE) {
      typeMetrics.shift();
    }

    this.metrics.set(type, typeMetrics);

    // Check for threshold violations
    this.checkThreshold(type);
  }

  /**
   * Create a timer for tracking operation duration
   */
  startTimer(type: MetricType): () => void {
    const startTime = performance.now();
    return () => {
      const durationMs = performance.now() - startTime;
      this.recordMetric(type, durationMs);
    };
  }

  /**
   * Check if current P95 exceeds threshold and trigger alert if needed
   */
  private checkThreshold(type: MetricType): void {
    const stats = this.getStats(type);
    const threshold = this.thresholds.get(type);

    if (!threshold || stats.count < 10) {
      // Need at least 10 samples for meaningful P95
      return;
    }

    if (stats.p95DurationMs > threshold.p95ThresholdMs) {
      const now = Date.now();
      const canAlert =
        !threshold.lastAlertAt || now - threshold.lastAlertAt > ALERT_COOLDOWN_MS;

      if (canAlert) {
        this.triggerAlert(type, stats.p95DurationMs, threshold.p95ThresholdMs);
        threshold.alertTriggered = true;
        threshold.lastAlertAt = now;
        this.thresholds.set(type, threshold);
      }
    } else if (threshold.alertTriggered && stats.p95DurationMs <= threshold.p95ThresholdMs) {
      // P95 recovered below threshold
      threshold.alertTriggered = false;
      this.thresholds.set(type, threshold);
    }
  }

  /**
   * Trigger a performance alert
   */
  private triggerAlert(type: MetricType, currentP95Ms: number, thresholdMs: number): void {
    const severity = currentP95Ms > thresholdMs * 2 ? 'critical' : 'warning';
    const typeLabels: Record<MetricType, string> = {
      capture: 'Capture flow',
      search: 'Search',
      ai: 'AI recognition',
      sync_upload: 'Sync upload',
      sync_download: 'Sync download',
    };

    const alert: PerformanceAlert = {
      id: `alert-${++this.alertIdCounter}`,
      type,
      severity,
      message: `${typeLabels[type]} P95 latency (${currentP95Ms.toFixed(0)}ms) exceeds threshold (${thresholdMs}ms)`,
      currentP95Ms,
      thresholdMs,
      triggeredAt: Date.now(),
      acknowledged: false,
    };

    this.alerts.push(alert);

    // Log the alert
    logWarning(alert.message, {
      componentName: 'PerformanceMonitoringService',
      metadata: {
        type,
        severity,
        currentP95Ms,
        thresholdMs,
      },
    });
  }

  /**
   * Get statistics for a specific metric type
   */
  getStats(type: MetricType): MetricStats {
    const typeMetrics = this.metrics.get(type) || [];

    if (typeMetrics.length === 0) {
      return {
        type,
        count: 0,
        avgDurationMs: 0,
        minDurationMs: 0,
        maxDurationMs: 0,
        p50DurationMs: 0,
        p95DurationMs: 0,
        p99DurationMs: 0,
        successRate: 100,
        lastUpdatedAt: Date.now(),
      };
    }

    const durations = typeMetrics.map((m) => m.durationMs).sort((a, b) => a - b);
    const sum = durations.reduce((a, b) => a + b, 0);

    return {
      type,
      count: durations.length,
      avgDurationMs: sum / durations.length,
      minDurationMs: durations[0],
      maxDurationMs: durations[durations.length - 1],
      p50DurationMs: this.percentile(durations, 50),
      p95DurationMs: this.percentile(durations, 95),
      p99DurationMs: this.percentile(durations, 99),
      successRate: 100, // Failures tracked separately if needed
      lastUpdatedAt: typeMetrics[typeMetrics.length - 1]?.timestamp || Date.now(),
    };
  }

  /**
   * Calculate percentile from sorted array
   */
  private percentile(sortedValues: number[], percentile: number): number {
    if (sortedValues.length === 0) return 0;
    const index = Math.ceil((percentile / 100) * sortedValues.length) - 1;
    return sortedValues[Math.max(0, Math.min(index, sortedValues.length - 1))];
  }

  /**
   * Get all stats for dashboard
   */
  getAllStats(): MetricStats[] {
    const types: MetricType[] = ['capture', 'search', 'ai', 'sync_upload', 'sync_download'];
    return types.map((type) => this.getStats(type));
  }

  /**
   * Get active (unacknowledged) alerts
   */
  getActiveAlerts(): PerformanceAlert[] {
    return this.alerts.filter((a) => !a.acknowledged);
  }

  /**
   * Get all alerts (including acknowledged)
   */
  getAllAlerts(): PerformanceAlert[] {
    return [...this.alerts];
  }

  /**
   * Acknowledge an alert
   */
  acknowledgeAlert(alertId: string): boolean {
    const alert = this.alerts.find((a) => a.id === alertId);
    if (alert) {
      alert.acknowledged = true;
      return true;
    }
    return false;
  }

  /**
   * Get current thresholds
   */
  getThresholds(): PerformanceThreshold[] {
    return Array.from(this.thresholds.values());
  }

  /**
   * Update a threshold
   */
  setThreshold(type: MetricType, p95ThresholdMs: number): void {
    const current = this.thresholds.get(type);
    if (current) {
      current.p95ThresholdMs = p95ThresholdMs;
      this.thresholds.set(type, current);
    }
  }

  /**
   * Get full dashboard summary
   */
  getDashboard(): PerformanceDashboard {
    const metrics = this.getAllStats();
    const alerts = this.getActiveAlerts();
    const thresholds = this.getThresholds();

    // Determine overall health
    let overallHealth: 'healthy' | 'degraded' | 'critical' = 'healthy';
    const criticalAlerts = alerts.filter((a) => a.severity === 'critical');
    const warningAlerts = alerts.filter((a) => a.severity === 'warning');

    if (criticalAlerts.length > 0) {
      overallHealth = 'critical';
    } else if (warningAlerts.length > 0) {
      overallHealth = 'degraded';
    }

    return {
      metrics,
      alerts,
      thresholds,
      overallHealth,
      lastUpdatedAt: Date.now(),
    };
  }

  /**
   * Get metrics for a specific time range
   */
  getMetricsInRange(
    type: MetricType,
    startTime: number,
    endTime: number
  ): PerformanceMetric[] {
    const typeMetrics = this.metrics.get(type) || [];
    return typeMetrics.filter(
      (m) => m.timestamp >= startTime && m.timestamp <= endTime
    );
  }

  /**
   * Get time series data for charting
   */
  getTimeSeries(
    type: MetricType,
    bucketSizeMs: number = 60000 // Default 1 minute buckets
  ): Array<{ timestamp: number; avgDurationMs: number; count: number }> {
    const typeMetrics = this.metrics.get(type) || [];
    if (typeMetrics.length === 0) return [];

    const buckets = new Map<number, { sum: number; count: number }>();

    for (const metric of typeMetrics) {
      const bucketKey = Math.floor(metric.timestamp / bucketSizeMs) * bucketSizeMs;
      const existing = buckets.get(bucketKey) || { sum: 0, count: 0 };
      buckets.set(bucketKey, {
        sum: existing.sum + metric.durationMs,
        count: existing.count + 1,
      });
    }

    return Array.from(buckets.entries())
      .map(([timestamp, data]) => ({
        timestamp,
        avgDurationMs: data.sum / data.count,
        count: data.count,
      }))
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  /**
   * Clear all metrics (for testing)
   */
  clearMetrics(): void {
    for (const type of this.metrics.keys()) {
      this.metrics.set(type, []);
    }
    this.alerts = [];
  }
}

// Singleton instance
let performanceMonitoringInstance: PerformanceMonitoringService | null = null;

/**
 * Get the performance monitoring service instance
 */
export function getPerformanceMonitoringService(): PerformanceMonitoringService {
  if (!performanceMonitoringInstance) {
    performanceMonitoringInstance = new PerformanceMonitoringService();
  }
  return performanceMonitoringInstance;
}

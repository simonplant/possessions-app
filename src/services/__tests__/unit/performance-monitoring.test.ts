/**
 * PerformanceMonitoringService Tests
 *
 * PERF-001: Unit tests for performance monitoring service
 */
import { PerformanceMonitoringService, MetricType } from '@/services/performance-monitoring';

// Mock the error logger
jest.mock('@/lib/error-logger', () => ({
  logWarning: jest.fn(),
  logError: jest.fn(),
}));

describe('PerformanceMonitoringService', () => {
  let service: PerformanceMonitoringService;

  beforeEach(() => {
    service = new PerformanceMonitoringService();
  });

  describe('recordMetric', () => {
    it('records a metric with duration', () => {
      service.recordMetric('search', 150);
      const stats = service.getStats('search');

      expect(stats.count).toBe(1);
      expect(stats.avgDurationMs).toBe(150);
    });

    it('records a metric with metadata', () => {
      service.recordMetric('search', 100, { query: 'test' });
      const stats = service.getStats('search');

      expect(stats.count).toBe(1);
    });

    it('records multiple metrics and calculates averages', () => {
      service.recordMetric('search', 100);
      service.recordMetric('search', 200);
      service.recordMetric('search', 300);
      const stats = service.getStats('search');

      expect(stats.count).toBe(3);
      expect(stats.avgDurationMs).toBe(200);
    });

    it('records metrics for different types independently', () => {
      service.recordMetric('search', 100);
      service.recordMetric('ai', 2000);

      expect(service.getStats('search').count).toBe(1);
      expect(service.getStats('ai').count).toBe(1);
    });
  });

  describe('startTimer', () => {
    it('returns a stop function that records duration', () => {
      const stopTimer = service.startTimer('capture');

      // Simulate some work
      const startTime = performance.now();
      while (performance.now() - startTime < 10) {
        // Wait 10ms
      }

      stopTimer();

      const stats = service.getStats('capture');
      expect(stats.count).toBe(1);
      expect(stats.avgDurationMs).toBeGreaterThan(0);
    });
  });

  describe('getStats', () => {
    it('returns zero stats for empty metrics', () => {
      const stats = service.getStats('search');

      expect(stats.count).toBe(0);
      expect(stats.avgDurationMs).toBe(0);
      expect(stats.p95DurationMs).toBe(0);
    });

    it('calculates min and max correctly', () => {
      service.recordMetric('search', 50);
      service.recordMetric('search', 150);
      service.recordMetric('search', 100);
      const stats = service.getStats('search');

      expect(stats.minDurationMs).toBe(50);
      expect(stats.maxDurationMs).toBe(150);
    });

    it('calculates p50 (median) correctly', () => {
      // Add values: 10, 20, 30, 40, 50
      for (let i = 1; i <= 5; i++) {
        service.recordMetric('search', i * 10);
      }
      const stats = service.getStats('search');

      // p50 of [10, 20, 30, 40, 50] should be 30
      expect(stats.p50DurationMs).toBe(30);
    });

    it('calculates p95 correctly', () => {
      // Add 100 values: 1, 2, 3, ..., 100
      for (let i = 1; i <= 100; i++) {
        service.recordMetric('search', i);
      }
      const stats = service.getStats('search');

      // p95 of 1-100 should be 95
      expect(stats.p95DurationMs).toBe(95);
    });

    it('calculates p99 correctly', () => {
      // Add 100 values: 1, 2, 3, ..., 100
      for (let i = 1; i <= 100; i++) {
        service.recordMetric('search', i);
      }
      const stats = service.getStats('search');

      // p99 of 1-100 should be 99
      expect(stats.p99DurationMs).toBe(99);
    });
  });

  describe('getAllStats', () => {
    it('returns stats for all metric types', () => {
      const allStats = service.getAllStats();

      expect(allStats.length).toBe(5);
      expect(allStats.map((s) => s.type)).toContain('capture');
      expect(allStats.map((s) => s.type)).toContain('search');
      expect(allStats.map((s) => s.type)).toContain('ai');
      expect(allStats.map((s) => s.type)).toContain('sync_upload');
      expect(allStats.map((s) => s.type)).toContain('sync_download');
    });
  });

  describe('threshold alerts', () => {
    it('does not trigger alert when p95 is below threshold', () => {
      // Add metrics below search threshold (200ms)
      for (let i = 0; i < 20; i++) {
        service.recordMetric('search', 50);
      }

      expect(service.getActiveAlerts().length).toBe(0);
    });

    it('triggers alert when p95 exceeds threshold', () => {
      // Add metrics that exceed search threshold (200ms) but less than 2x
      for (let i = 0; i < 20; i++) {
        service.recordMetric('search', 300); // 1.5x threshold - should be warning
      }

      const alerts = service.getActiveAlerts();
      expect(alerts.length).toBe(1);
      expect(alerts[0].type).toBe('search');
      expect(alerts[0].severity).toBe('warning');
    });

    it('triggers critical alert when p95 is more than 2x threshold', () => {
      // Add metrics that more than double the threshold
      for (let i = 0; i < 20; i++) {
        service.recordMetric('search', 500); // More than 2x the 200ms threshold
      }

      const alerts = service.getActiveAlerts();
      expect(alerts.length).toBe(1);
      expect(alerts[0].severity).toBe('critical');
    });

    it('requires minimum 10 samples before alerting', () => {
      // Add only 5 samples above threshold
      for (let i = 0; i < 5; i++) {
        service.recordMetric('search', 500);
      }

      expect(service.getActiveAlerts().length).toBe(0);
    });
  });

  describe('acknowledgeAlert', () => {
    it('acknowledges an existing alert', () => {
      // Trigger an alert
      for (let i = 0; i < 20; i++) {
        service.recordMetric('search', 500);
      }

      const alerts = service.getActiveAlerts();
      expect(alerts.length).toBe(1);

      const result = service.acknowledgeAlert(alerts[0].id);
      expect(result).toBe(true);
      expect(service.getActiveAlerts().length).toBe(0);
    });

    it('returns false for non-existent alert', () => {
      const result = service.acknowledgeAlert('non-existent-id');
      expect(result).toBe(false);
    });
  });

  describe('getThresholds', () => {
    it('returns all thresholds', () => {
      const thresholds = service.getThresholds();

      expect(thresholds.length).toBe(5);

      const searchThreshold = thresholds.find((t) => t.type === 'search');
      expect(searchThreshold?.p95ThresholdMs).toBe(200);

      const captureThreshold = thresholds.find((t) => t.type === 'capture');
      expect(captureThreshold?.p95ThresholdMs).toBe(10000);

      const aiThreshold = thresholds.find((t) => t.type === 'ai');
      expect(aiThreshold?.p95ThresholdMs).toBe(5000);
    });
  });

  describe('setThreshold', () => {
    it('updates a threshold', () => {
      service.setThreshold('search', 100);

      const thresholds = service.getThresholds();
      const searchThreshold = thresholds.find((t) => t.type === 'search');
      expect(searchThreshold?.p95ThresholdMs).toBe(100);
    });
  });

  describe('getDashboard', () => {
    it('returns dashboard with all components', () => {
      const dashboard = service.getDashboard();

      expect(dashboard.metrics).toBeDefined();
      expect(dashboard.alerts).toBeDefined();
      expect(dashboard.thresholds).toBeDefined();
      expect(dashboard.overallHealth).toBeDefined();
      expect(dashboard.lastUpdatedAt).toBeDefined();
    });

    it('reports healthy status when no alerts', () => {
      const dashboard = service.getDashboard();
      expect(dashboard.overallHealth).toBe('healthy');
    });

    it('reports degraded status with warning alerts', () => {
      // Trigger a warning alert (just over threshold)
      for (let i = 0; i < 20; i++) {
        service.recordMetric('search', 250); // Just over 200ms threshold
      }

      const dashboard = service.getDashboard();
      expect(dashboard.overallHealth).toBe('degraded');
    });

    it('reports critical status with critical alerts', () => {
      // Trigger a critical alert (more than 2x threshold)
      for (let i = 0; i < 20; i++) {
        service.recordMetric('search', 500); // 2.5x the 200ms threshold
      }

      const dashboard = service.getDashboard();
      expect(dashboard.overallHealth).toBe('critical');
    });
  });

  describe('getMetricsInRange', () => {
    it('returns metrics within time range', () => {
      const now = Date.now();

      // Record metric
      service.recordMetric('search', 100);

      // Get metrics in range (last minute)
      const metrics = service.getMetricsInRange('search', now - 60000, now + 1000);
      expect(metrics.length).toBe(1);
    });

    it('returns empty array for metrics outside range', () => {
      // Record metric
      service.recordMetric('search', 100);

      // Get metrics from the past (before they were recorded)
      const metrics = service.getMetricsInRange('search', 0, 1000);
      expect(metrics.length).toBe(0);
    });
  });

  describe('getTimeSeries', () => {
    it('returns empty array for no metrics', () => {
      const series = service.getTimeSeries('search');
      expect(series.length).toBe(0);
    });

    it('returns bucketed data', () => {
      // Add some metrics
      service.recordMetric('search', 100);
      service.recordMetric('search', 200);

      const series = service.getTimeSeries('search', 60000);
      expect(series.length).toBeGreaterThan(0);
      expect(series[0]).toHaveProperty('timestamp');
      expect(series[0]).toHaveProperty('avgDurationMs');
      expect(series[0]).toHaveProperty('count');
    });
  });

  describe('clearMetrics', () => {
    it('clears all metrics and alerts', () => {
      // Add metrics and trigger alert
      for (let i = 0; i < 20; i++) {
        service.recordMetric('search', 500);
      }

      expect(service.getStats('search').count).toBe(20);
      expect(service.getActiveAlerts().length).toBe(1);

      service.clearMetrics();

      expect(service.getStats('search').count).toBe(0);
      expect(service.getActiveAlerts().length).toBe(0);
    });
  });

  describe('metric types', () => {
    const metricTypes: MetricType[] = ['capture', 'search', 'ai', 'sync_upload', 'sync_download'];

    it.each(metricTypes)('supports %s metric type', (type) => {
      service.recordMetric(type, 100);
      const stats = service.getStats(type);
      expect(stats.count).toBe(1);
    });
  });
});

describe('getPerformanceMonitoringService', () => {
  it('returns singleton instance', async () => {
    // Dynamic import to get the singleton function
    const { getPerformanceMonitoringService } = await import('@/services/performance-monitoring');

    const instance1 = getPerformanceMonitoringService();
    const instance2 = getPerformanceMonitoringService();

    expect(instance1).toBe(instance2);
  });
});

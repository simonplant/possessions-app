/**
 * @jest-environment jsdom
 */
import {
  compressImage,
  createCaptureTimer,
  markTiming,
  finalizeTiming,
  logCaptureMetrics,
  storeMetrics,
  getCaptureStats,
  type CaptureMetrics,
} from '../capture-performance';

describe('capture-performance', () => {
  describe('createCaptureTimer', () => {
    it('creates timer with captureStart timestamp', () => {
      const before = Date.now();
      const timer = createCaptureTimer();
      const after = Date.now();

      expect(timer.captureStart).toBeGreaterThanOrEqual(before);
      expect(timer.captureStart).toBeLessThanOrEqual(after);
    });
  });

  describe('markTiming', () => {
    it('marks timing with current timestamp when no value provided', () => {
      const timer = createCaptureTimer();
      const before = Date.now();

      markTiming(timer, 'aiRequestStart');

      const after = Date.now();
      expect(timer.aiRequestStart).toBeGreaterThanOrEqual(before);
      expect(timer.aiRequestStart).toBeLessThanOrEqual(after);
    });

    it('marks timing with provided value', () => {
      const timer = createCaptureTimer();
      markTiming(timer, 'originalSize', 1024000);

      expect(timer.originalSize).toBe(1024000);
    });
  });

  describe('finalizeTiming', () => {
    it('calculates total duration', async () => {
      const timer = createCaptureTimer();

      // Simulate some work
      await new Promise((resolve) => setTimeout(resolve, 10));

      const result = finalizeTiming(timer);

      // Allow for timing variance
      expect(result.totalDuration).toBeGreaterThanOrEqual(5);
    });

    it('calculates compression ratio when sizes are present', () => {
      const timer = createCaptureTimer();
      timer.originalSize = 1000000;
      timer.compressedSize = 250000;

      const result = finalizeTiming(timer);

      expect(result.compressionRatio).toBe(0.25);
    });

    it('does not calculate compression ratio when sizes are missing', () => {
      const timer = createCaptureTimer();
      const result = finalizeTiming(timer);

      expect(result.compressionRatio).toBeUndefined();
    });
  });

  describe('logCaptureMetrics', () => {
    it('logs metrics without throwing', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      const metrics: CaptureMetrics = {
        captureStart: Date.now() - 5000,
        compressionStart: Date.now() - 4000,
        compressionEnd: Date.now() - 3500,
        aiRequestStart: Date.now() - 3500,
        aiRequestEnd: Date.now() - 1000,
        saveStart: Date.now() - 1000,
        saveEnd: Date.now() - 100,
        totalDuration: 4900,
        originalSize: 2000000,
        compressedSize: 400000,
        compressionRatio: 0.2,
      };

      expect(() => logCaptureMetrics(metrics, 'TestContext')).not.toThrow();
      expect(consoleSpy).toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    it('handles partial metrics', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      const metrics: CaptureMetrics = {
        captureStart: Date.now() - 1000,
        totalDuration: 1000,
      };

      expect(() => logCaptureMetrics(metrics)).not.toThrow();

      consoleSpy.mockRestore();
    });
  });

  describe('storeMetrics and getCaptureStats', () => {
    beforeEach(() => {
      // Clear storage by storing many empty entries
      for (let i = 0; i < 150; i++) {
        storeMetrics({ captureStart: 0, totalDuration: undefined });
      }
    });

    it('returns zero stats when no valid metrics stored', () => {
      const stats = getCaptureStats();

      expect(stats.count).toBeGreaterThan(0);
      expect(stats.avgDuration).toBe(0);
    });

    it('stores and retrieves metrics', () => {
      const metrics: CaptureMetrics = {
        captureStart: Date.now() - 5000,
        totalDuration: 5000,
        compressionRatio: 0.5,
      };

      storeMetrics(metrics);
      const stats = getCaptureStats();

      expect(stats.count).toBeGreaterThan(0);
    });

    it('calculates p95 duration correctly', () => {
      // Clear with valid metrics
      for (let i = 0; i < 100; i++) {
        storeMetrics({
          captureStart: Date.now() - 5000,
          totalDuration: 5000 + i * 10, // 5000-5990ms range
        });
      }

      const stats = getCaptureStats();

      expect(stats.p95Duration).toBeGreaterThanOrEqual(5000);
      expect(stats.p95Duration).toBeLessThanOrEqual(6000);
    });

    it('calculates under10Seconds percentage', () => {
      // Store metrics all under 10 seconds
      for (let i = 0; i < 100; i++) {
        storeMetrics({
          captureStart: Date.now() - 8000,
          totalDuration: 8000, // All under 10s
        });
      }

      const stats = getCaptureStats();

      expect(stats.under10Seconds).toBe(100);
    });
  });

  describe('compressImage', () => {
    // Create a small base64 image for testing
    const createTestImage = (sizeBytes: number): string => {
      // Create a simple PNG-like base64 string
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
      let base64 = '';
      const neededChars = Math.ceil((sizeBytes * 4) / 3);
      for (let i = 0; i < neededChars; i++) {
        base64 += chars[Math.floor(Math.random() * chars.length)];
      }
      // Pad to make valid base64
      while (base64.length % 4 !== 0) {
        base64 += '=';
      }
      return base64;
    };

    it('returns original data if already under target size', async () => {
      const smallImage = createTestImage(100); // 100 bytes
      const result = await compressImage(smallImage, 500);

      expect(result.data).toBe(smallImage);
      expect(result.originalSize).toBe(result.compressedSize);
    });

    it('returns size information', async () => {
      const testImage = createTestImage(200);
      const result = await compressImage(testImage, 500);

      expect(result.originalSize).toBeGreaterThan(0);
      expect(result.compressedSize).toBeGreaterThan(0);
    });

    it('handles empty image data gracefully', async () => {
      const result = await compressImage('', 500);

      expect(result.data).toBe('');
      expect(result.originalSize).toBe(0);
      expect(result.compressedSize).toBe(0);
    });
  });
});

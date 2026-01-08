/**
 * Capture Performance Utilities
 *
 * B1-006: Capture timing optimization - Achieve <10 second capture
 *
 * Features:
 * - Image compression to target <500KB
 * - Capture timing measurement and logging
 * - Performance metrics collection
 */

export interface CaptureMetrics {
  captureStart: number;
  compressionStart?: number;
  compressionEnd?: number;
  uploadStart?: number;
  uploadEnd?: number;
  aiRequestStart?: number;
  aiRequestEnd?: number;
  saveStart?: number;
  saveEnd?: number;
  totalDuration?: number;
  originalSize?: number;
  compressedSize?: number;
  compressionRatio?: number;
}

export interface CaptureTimingResult {
  success: boolean;
  metrics: CaptureMetrics;
  error?: string;
}

/**
 * Compress an image to target size while maintaining quality
 * Target: <500KB for optimal upload and AI processing
 *
 * @param imageData - Base64 image data (without prefix)
 * @param targetSizeKB - Target size in KB (default 500)
 * @param minQuality - Minimum quality to use (default 0.3)
 * @returns Compressed base64 image data
 */
export async function compressImage(
  imageData: string,
  targetSizeKB: number = 500,
  minQuality: number = 0.3
): Promise<{ data: string; originalSize: number; compressedSize: number }> {
  // Convert base64 to blob
  const byteString = atob(imageData);
  const originalSize = byteString.length;

  // If already under target, return as-is
  if (originalSize <= targetSizeKB * 1024) {
    return {
      data: imageData,
      originalSize,
      compressedSize: originalSize,
    };
  }

  // Create image element
  const img = new Image();
  const blob = base64ToBlob(imageData);

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = URL.createObjectURL(blob);
  });

  // Calculate scale factor based on original size
  const targetBytes = targetSizeKB * 1024;
  let quality = 0.9;
  let scaleFactor = 1.0;

  // If image is very large, scale down dimensions first
  if (originalSize > targetBytes * 4) {
    scaleFactor = Math.sqrt(targetBytes * 2 / originalSize);
    scaleFactor = Math.max(scaleFactor, 0.25); // Don't scale below 25%
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to get canvas context');
  }

  canvas.width = Math.floor(img.width * scaleFactor);
  canvas.height = Math.floor(img.height * scaleFactor);

  // Draw scaled image
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Clean up object URL
  URL.revokeObjectURL(img.src);

  // Iteratively reduce quality until under target
  let compressedData = '';
  let compressedSize = originalSize;

  while (quality >= minQuality && compressedSize > targetBytes) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    compressedData = dataUrl.split(',')[1];
    compressedSize = atob(compressedData).length;

    if (compressedSize <= targetBytes) {
      break;
    }

    quality -= 0.1;
  }

  // If still too large after quality reduction, scale down more
  if (compressedSize > targetBytes && scaleFactor > 0.25) {
    scaleFactor = Math.sqrt(targetBytes / compressedSize) * scaleFactor;
    scaleFactor = Math.max(scaleFactor, 0.25);

    canvas.width = Math.floor(img.width * scaleFactor);
    canvas.height = Math.floor(img.height * scaleFactor);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    compressedData = dataUrl.split(',')[1];
    compressedSize = atob(compressedData).length;
  }

  return {
    data: compressedData,
    originalSize,
    compressedSize,
  };
}

/**
 * Convert base64 string to Blob
 */
function base64ToBlob(base64: string, mimeType: string = 'image/jpeg'): Blob {
  const byteCharacters = atob(base64);
  const byteNumbers = new Array(byteCharacters.length);

  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }

  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type: mimeType });
}

/**
 * Create a capture timing tracker
 */
export function createCaptureTimer(): CaptureMetrics {
  return {
    captureStart: Date.now(),
  };
}

/**
 * Mark a timing milestone
 */
export function markTiming<K extends keyof CaptureMetrics>(
  metrics: CaptureMetrics,
  key: K,
  value?: CaptureMetrics[K]
): void {
  metrics[key] = value ?? (Date.now() as CaptureMetrics[K]);
}

/**
 * Calculate total duration and finalize metrics
 */
export function finalizeTiming(metrics: CaptureMetrics): CaptureMetrics {
  const now = Date.now();
  metrics.totalDuration = now - metrics.captureStart;

  if (metrics.originalSize && metrics.compressedSize) {
    metrics.compressionRatio = metrics.compressedSize / metrics.originalSize;
  }

  return metrics;
}

/**
 * Log capture metrics for monitoring
 */
export function logCaptureMetrics(metrics: CaptureMetrics, context?: string): void {
  const phases: string[] = [];

  if (metrics.compressionEnd && metrics.compressionStart) {
    phases.push(`compression: ${metrics.compressionEnd - metrics.compressionStart}ms`);
  }
  if (metrics.uploadEnd && metrics.uploadStart) {
    phases.push(`upload: ${metrics.uploadEnd - metrics.uploadStart}ms`);
  }
  if (metrics.aiRequestEnd && metrics.aiRequestStart) {
    phases.push(`ai: ${metrics.aiRequestEnd - metrics.aiRequestStart}ms`);
  }
  if (metrics.saveEnd && metrics.saveStart) {
    phases.push(`save: ${metrics.saveEnd - metrics.saveStart}ms`);
  }

  const sizeInfo = metrics.originalSize && metrics.compressedSize
    ? ` | size: ${formatBytes(metrics.originalSize)} → ${formatBytes(metrics.compressedSize)} (${Math.round((metrics.compressionRatio || 1) * 100)}%)`
    : '';

  console.log(
    `[Capture Performance]${context ? ` ${context}` : ''} total: ${metrics.totalDuration}ms | ${phases.join(' | ')}${sizeInfo}`
  );
}

/**
 * Format bytes to human-readable string
 */
function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

/**
 * Storage for capture metrics (for monitoring/analytics)
 */
const metricsStorage: CaptureMetrics[] = [];
const MAX_STORED_METRICS = 100;

/**
 * Store metrics for later analysis
 */
export function storeMetrics(metrics: CaptureMetrics): void {
  metricsStorage.push({ ...metrics });

  // Keep only recent metrics
  if (metricsStorage.length > MAX_STORED_METRICS) {
    metricsStorage.shift();
  }
}

/**
 * Get capture performance statistics
 */
export function getCaptureStats(): {
  count: number;
  avgDuration: number;
  p95Duration: number;
  avgCompressionRatio: number;
  under10Seconds: number;
} {
  if (metricsStorage.length === 0) {
    return {
      count: 0,
      avgDuration: 0,
      p95Duration: 0,
      avgCompressionRatio: 0,
      under10Seconds: 0,
    };
  }

  const durations = metricsStorage
    .map(m => m.totalDuration || 0)
    .filter(d => d > 0)
    .sort((a, b) => a - b);

  const compressionRatios = metricsStorage
    .map(m => m.compressionRatio || 1)
    .filter(r => r < 1);

  const p95Index = Math.floor(durations.length * 0.95);
  const under10s = durations.filter(d => d < 10000).length;

  return {
    count: metricsStorage.length,
    avgDuration: durations.length > 0
      ? durations.reduce((a, b) => a + b, 0) / durations.length
      : 0,
    p95Duration: durations[p95Index] || durations[durations.length - 1] || 0,
    avgCompressionRatio: compressionRatios.length > 0
      ? compressionRatios.reduce((a, b) => a + b, 0) / compressionRatios.length
      : 1,
    under10Seconds: durations.length > 0
      ? (under10s / durations.length) * 100
      : 0,
  };
}

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

interface AnalyzeSyncRequest {
  imageData: string;
  mode?: 'container' | 'single';
  context?: {
    containerType?: string;
    containerName?: string;
    location?: string;
    hint?: string;
  };
}

/**
 * POST /api/vision/analyze-sync
 *
 * Synchronous image analysis for fast capture flow.
 * B1-006: Capture timing optimization - Achieve <10 second capture
 *
 * Unlike /api/vision/analyze (queue-based), this endpoint returns
 * results directly for optimized capture performance.
 */
export const POST = withAuth(async (request) => {
  const startTime = Date.now();

  const parsed = await parseJsonBody<AnalyzeSyncRequest>(request);
  if (!parsed.success) return parsed.response;

  const { imageData, mode = 'container', context } = parsed.data;

  if (!imageData) {
    return ApiError.badRequest('imageData is required');
  }

  const factory = ServiceFactory.getInstance();
  const visionService = factory.getVisionService();

  try {
    let items;

    if (mode === 'single') {
      // Single item quick capture
      const item = await visionService.quickItemCapture(imageData);
      items = item ? [item] : [];
    } else {
      // Container contents analysis (multiple items)
      items = await visionService.analyzeContainerContents(imageData, 'image/jpeg', {
        containerType: context?.containerType,
        location: context?.location,
        hint: context?.hint,
      });
    }

    const duration = Date.now() - startTime;

    // Log timing for performance monitoring
    console.log(`[Vision Analyze] mode=${mode} items=${items.length} duration=${duration}ms`);

    return NextResponse.json({
      items,
      timing: {
        durationMs: duration,
      },
    });
  } catch (error) {
    console.error('[Vision Analyze] Error:', error);
    return ApiError.internal('Failed to analyze image');
  }
});

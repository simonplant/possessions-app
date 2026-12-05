import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { logError } from '@/lib/error-logger';
import { UnsupportedImageError, visionMediaType, type VisionMediaType } from '@/services/vision';

interface AnalyzeSyncRequest {
  imageData?: string;
  mode?: 'container' | 'single';
  context?: {
    containerType?: string;
    location?: string;
    hint?: string;
  };
}

/**
 * POST /api/vision/analyze-sync
 *
 * Analyzes a base64 image and returns candidate items. The media type is read from the bytes.
 * URL input is not accepted here (it returns behind the R20 fetcher).
 */
export const POST = withAuth(async (request) => {
  const startTime = Date.now();

  const parsed = await parseJsonBody<AnalyzeSyncRequest>(request);
  if (!parsed.success) return parsed.response;

  const { imageData, mode = 'container', context } = parsed.data;
  if (typeof imageData !== 'string' || !imageData) {
    return ApiError.badRequest('imageData (base64) is required');
  }

  let mediaType: VisionMediaType;
  try {
    mediaType = visionMediaType(imageData);
  } catch (error) {
    if (error instanceof UnsupportedImageError) return ApiError.badRequest(error.message);
    throw error;
  }

  const visionService = ServiceFactory.getInstance().getVisionService();
  try {
    const items =
      mode === 'single'
        ? [await visionService.quickItemCapture(imageData, mediaType)].filter((i) => i !== null)
        : await visionService.analyzeContainerContents(imageData, mediaType, {
            containerType: context?.containerType,
            location: context?.location,
            hint: context?.hint,
          });

    return NextResponse.json({
      data: items,
      meta: { timing: { durationMs: Date.now() - startTime } },
    });
  } catch (error) {
    logError(error, { route: '/api/vision/analyze-sync', userAction: 'analyzeImage' });
    return ApiError.internal('Failed to analyze image');
  }
});

import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { DuplicateDetectionService } from '@/services/duplicate-detection';
import { withAuth } from '@/lib/api';
import { logError } from '@/lib/error-logger';

const duplicateDetectionService = new DuplicateDetectionService(db);

// GET /api/data-quality/duplicates - Get potential duplicate items
export const GET = withAuth(async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;

  // Parse options from query params
  // Convert threshold (0-1 scale) to minConfidence (0-100 scale) for backwards compatibility
  const thresholdParam = searchParams.get('threshold');
  const minConfidenceParam = searchParams.get('minConfidence');

  let minConfidence = 70; // Default
  if (minConfidenceParam) {
    minConfidence = parseInt(minConfidenceParam, 10);
    if (isNaN(minConfidence) || minConfidence < 0 || minConfidence > 100) {
      return NextResponse.json(
        { error: 'Invalid minConfidence: must be a number between 0 and 100' },
        { status: 400 }
      );
    }
  } else if (thresholdParam) {
    // Backwards compatibility: convert 0-1 threshold to 0-100 confidence
    const threshold = parseFloat(thresholdParam);
    if (isNaN(threshold) || threshold < 0 || threshold > 1) {
      return NextResponse.json(
        { error: 'Invalid threshold: must be a number between 0 and 1' },
        { status: 400 }
      );
    }
    minConfidence = Math.round(threshold * 100);
  }

  const limitParam = searchParams.get('limit');
  let limit = 100;
  if (limitParam) {
    limit = parseInt(limitParam, 10);
    if (isNaN(limit) || limit < 1 || limit > 1000) {
      return NextResponse.json(
        { error: 'Invalid limit: must be a number between 1 and 1000' },
        { status: 400 }
      );
    }
  }

  const includePhotoSimilarity = searchParams.get('includePhotoSimilarity') === 'true';

  try {
    const result = await duplicateDetectionService.detectDuplicates(userId, {
      minConfidence,
      limit,
      includePhotoSimilarity,
    });

    return NextResponse.json({
      data: {
        pairs: result.pairs,
        totalPairs: result.totalPairs,
        scannedItems: result.scannedItems,
        detectionTimeMs: result.detectionTimeMs,
      },
    });
  } catch (error) {
    logError(error instanceof Error ? error : new Error(String(error)), {
      route: '/api/data-quality/duplicates',
      userAction: 'detectDuplicates',
      userId,
    });

    return NextResponse.json(
      { error: 'Failed to detect duplicates' },
      { status: 500 }
    );
  }
});

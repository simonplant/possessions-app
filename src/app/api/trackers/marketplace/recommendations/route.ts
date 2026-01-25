/**
 * Tracker Recommendations API Route
 * HW-INT-002: Bluetooth tracker marketplace - AirTag, Tile affiliate
 *
 * GET /api/trackers/marketplace/recommendations - Get personalized tracker recommendations
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';
import type { TrackerUseCase, ContainerContext } from '@/services/tracker-marketplace';

/**
 * GET /api/trackers/marketplace/recommendations
 * Get personalized tracker recommendations
 *
 * Query params:
 * - useCase: Primary use case (moving, storage, travel, daily, valuables)
 * - containerType: Type of container (box, suitcase, bin, crate, bag)
 * - isForMoving: Boolean - is this for a move
 * - isForStorage: Boolean - is this for storage
 * - hasValuables: Boolean - does container have valuable items
 * - platform: User platform (ios, android)
 * - limit: Maximum number of recommendations (default 3)
 */
export const GET = withAuth(async (req: NextRequest) => {
  try {
    const factory = ServiceFactory.getInstance();
    const service = factory.getTrackerMarketplaceService();

    const { searchParams } = new URL(req.url);
    const useCase = searchParams.get('useCase') as TrackerUseCase | null;
    const containerType = searchParams.get('containerType') as ContainerContext['type'];
    const isForMoving = searchParams.get('isForMoving') === 'true';
    const isForStorage = searchParams.get('isForStorage') === 'true';
    const hasValuables = searchParams.get('hasValuables') === 'true';
    const platform = searchParams.get('platform') as 'ios' | 'android' | 'unknown';
    const limit = parseInt(searchParams.get('limit') || '3', 10);

    // If a specific use case is provided, get top recommendations for that
    if (useCase) {
      const recommendations = await service.getTopRecommendations(useCase, limit);
      const useCaseExplanation = service.getUseCaseExplanation(useCase);

      return NextResponse.json({
        data: {
          recommendations,
          useCase: useCaseExplanation,
        },
      });
    }

    // Otherwise, get recommendations based on container context
    const context: ContainerContext = {
      type: containerType || undefined,
      isForMoving,
      isForStorage,
      hasValuables,
    };

    const recommendations = await service.getRecommendationsForContainer(
      context,
      platform || 'unknown'
    );

    return NextResponse.json({
      data: {
        recommendations: recommendations.slice(0, limit),
        context,
      },
    });
  } catch (error) {
    logError(error, {
      route: '/api/trackers/marketplace/recommendations',
      userAction: 'getRecommendations',
    });
    return NextResponse.json({ error: 'Failed to fetch recommendations' }, { status: 500 });
  }
});

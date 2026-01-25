import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api/middleware';
import { logError } from '@/lib/error-logger';

/**
 * Printer Recommendations API
 * HW-INT-001: Label printer marketplace - Brother, DYMO, Rollo affiliate
 *
 * GET /api/printer-marketplace/recommendations - Get recommended printers based on use case
 */

const factory = ServiceFactory.getInstance();

// GET /api/printer-marketplace/recommendations - Get recommended printers
export const GET = withAuth(async (request: NextRequest) => {
  try {
    const printerMarketplaceService = factory.getPrinterMarketplaceService();
    const { searchParams } = new URL(request.url);

    // Parse use case (default to 'all')
    const useCase = (searchParams.get('useCase') || 'all') as
      | 'home'
      | 'office'
      | 'warehouse'
      | 'mobile'
      | 'all';

    const recommendations = await printerMarketplaceService.getRecommendations(useCase);

    // Return top 5 recommendations
    const topRecommendations = recommendations.slice(0, 5);

    return NextResponse.json({ data: topRecommendations });
  } catch (error) {
    logError(error, {
      route: '/api/printer-marketplace/recommendations',
      userAction: 'getRecommendations',
    });
    return NextResponse.json({ error: 'Failed to load recommendations' }, { status: 500 });
  }
});

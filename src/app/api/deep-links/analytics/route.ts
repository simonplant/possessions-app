import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api/middleware';

/**
 * Deep Link Analytics API
 * INTEG-002: Deep linking service - Generate tracked links to partners
 *
 * GET /api/deep-links/analytics - Get analytics for user's deep links
 */

const factory = ServiceFactory.getInstance();
const deepLinkService = factory.getDeepLinkService();

// GET /api/deep-links/analytics - Get user's deep link analytics
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const partnerId = searchParams.get('partnerId');
  const startDateStr = searchParams.get('startDate');
  const endDateStr = searchParams.get('endDate');

  // Parse date filters
  let startDate: Date | undefined;
  let endDate: Date | undefined;

  if (startDateStr) {
    startDate = new Date(startDateStr);
    if (isNaN(startDate.getTime())) {
      return ApiError.badRequest('Invalid startDate format');
    }
  }

  if (endDateStr) {
    endDate = new Date(endDateStr);
    if (isNaN(endDate.getTime())) {
      return ApiError.badRequest('Invalid endDate format');
    }
  }

  // Get analytics - either for specific partner or all user's links
  const analytics = partnerId
    ? await deepLinkService.getPartnerAnalytics(partnerId, { startDate, endDate })
    : await deepLinkService.getUserAnalytics(userId, { startDate, endDate });

  return NextResponse.json({
    data: analytics,
    meta: {
      startDate: startDate?.toISOString(),
      endDate: endDate?.toISOString(),
      partnerId,
    },
  });
});

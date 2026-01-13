import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api/middleware';
import { safeParseISO8601DateOptional } from '@/lib/validation';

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
  const startDateParam = searchParams.get('startDate');
  const endDateParam = searchParams.get('endDate');

  // Validate date parameters (SEC-010: ISO 8601 format validation)
  const startDateResult = safeParseISO8601DateOptional(startDateParam, { fieldName: 'startDate' });
  if (startDateResult && !startDateResult.success) {
    return ApiError.badRequest(startDateResult.error);
  }

  const endDateResult = safeParseISO8601DateOptional(endDateParam, { fieldName: 'endDate' });
  if (endDateResult && !endDateResult.success) {
    return ApiError.badRequest(endDateResult.error);
  }

  const startDate = startDateResult?.value;
  const endDate = endDateResult?.value;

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

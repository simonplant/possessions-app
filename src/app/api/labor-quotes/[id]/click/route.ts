import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingLaborService = factory.getMovingLaborService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// POST /api/labor-quotes/[id]/click - Track booking link click
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const quote = await movingLaborService.getQuote(params!.id);
  if (!quote) {
    return ApiError.notFound('Quote');
  }

  // Verify ownership via project
  const project = await movingService.getProject(quote.projectId);
  if (!project || project.userId !== userId) {
    return ApiError.notFound('Quote');
  }

  // Parse optional context from body
  const parsed = await parseJsonBody<{
    deviceType?: 'mobile' | 'tablet' | 'desktop';
    userAgent?: string;
  }>(request);

  const context = parsed.success ? parsed.data : {};

  const result = await movingLaborService.trackBookingClick(params!.id, userId, {
    deviceType: context.deviceType,
    userAgent: context.userAgent,
  });

  if (!result) {
    return ApiError.internal('Failed to track click');
  }

  return NextResponse.json({
    data: {
      quote: result.quote,
      trackingId: result.trackingId,
      bookingUrl: result.quote.bookingUrl,
    },
  });
});

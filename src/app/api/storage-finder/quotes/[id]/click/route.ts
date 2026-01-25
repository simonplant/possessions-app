import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

// POST /api/storage-finder/quotes/[id]/click - Track a reservation link click
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const storageFinderService = factory.getStorageFinderService();

  const parsed = await parseJsonBody<{
    deviceType?: 'mobile' | 'tablet' | 'desktop';
    userAgent?: string;
  }>(request);

  const context = parsed.success ? parsed.data : {};

  const result = await storageFinderService.trackReservationClick(params!.id, userId, {
    deviceType: context.deviceType,
    userAgent: context.userAgent,
  });

  if (!result) {
    return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  }

  return NextResponse.json({
    data: {
      quote: result.quote,
      trackingId: result.trackingId,
      reservationUrl: result.quote.reservationUrl,
    },
  });
});

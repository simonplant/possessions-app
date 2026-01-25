import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();
const moverQuoteService = factory.getFullserviceMoverQuoteService();

type RouteParams = { id: string; quoteId: string };

// POST /api/moves/[id]/mover-quotes/[quoteId]/track-click - Track booking link click
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  // Verify quote exists and belongs to this project
  const existingQuote = await moverQuoteService.getQuote(params!.quoteId);
  if (!existingQuote || existingQuote.projectId !== params!.id) {
    return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  }

  const parsed = await parseJsonBody<{
    deviceType?: 'mobile' | 'tablet' | 'desktop';
    userAgent?: string;
  }>(request);

  const context = parsed.success ? parsed.data : undefined;

  const result = await moverQuoteService.trackBookingClick(params!.quoteId, userId, context);
  if (!result) {
    return NextResponse.json({ error: 'Failed to track click' }, { status: 500 });
  }

  return NextResponse.json({
    data: {
      quote: result.quote,
      trackingId: result.trackingId,
      bookingUrl: result.quote.bookingUrl,
    },
  });
});

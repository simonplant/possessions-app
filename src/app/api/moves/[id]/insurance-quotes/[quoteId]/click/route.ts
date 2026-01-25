import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();
const movingInsuranceService = factory.getMovingInsuranceService();

type RouteParams = { id: string; quoteId: string };

// POST /api/moves/[id]/insurance-quotes/[quoteId]/click - Track purchase link click
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const quote = await movingInsuranceService.getQuote(params!.quoteId);

  if (!quote || quote.projectId !== params!.id) {
    return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  }

  const parsed = await parseJsonBody<{
    deviceType?: 'mobile' | 'tablet' | 'desktop';
    userAgent?: string;
  }>(request);
  if (!parsed.success) return parsed.response;

  const result = await movingInsuranceService.trackPurchaseClick(
    params!.quoteId,
    userId,
    parsed.data
  );

  if (!result) {
    return NextResponse.json({ error: 'Failed to track click' }, { status: 500 });
  }

  return NextResponse.json({
    data: {
      quote: result.quote,
      trackingId: result.trackingId,
      purchaseUrl: result.quote.purchaseUrl,
    },
  });
});

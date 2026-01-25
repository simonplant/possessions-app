import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();
const movingInsuranceService = factory.getMovingInsuranceService();

type RouteParams = { id: string; quoteId: string };

// GET /api/moves/[id]/insurance-quotes/[quoteId] - Get a specific quote
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const quote = await movingInsuranceService.getQuote(params!.quoteId);

  if (!quote || quote.projectId !== params!.id) {
    return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  }

  return NextResponse.json({ data: quote });
});

// PUT /api/moves/[id]/insurance-quotes/[quoteId] - Select this quote
export const PUT = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const quote = await movingInsuranceService.getQuote(params!.quoteId);

  if (!quote || quote.projectId !== params!.id) {
    return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  }

  const updated = await movingInsuranceService.selectQuote(params!.quoteId);

  return NextResponse.json({ data: updated });
});

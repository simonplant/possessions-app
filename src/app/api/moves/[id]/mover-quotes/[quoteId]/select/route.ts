import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();
const moverQuoteService = factory.getFullserviceMoverQuoteService();

type RouteParams = { id: string; quoteId: string };

// POST /api/moves/[id]/mover-quotes/[quoteId]/select - Select a quote
export const POST = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  // Verify quote exists and belongs to this project
  const existingQuote = await moverQuoteService.getQuote(params!.quoteId);
  if (!existingQuote || existingQuote.projectId !== params!.id) {
    return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  }

  const quote = await moverQuoteService.selectQuote(params!.quoteId);
  if (!quote) {
    return NextResponse.json({ error: 'Failed to select quote' }, { status: 500 });
  }

  return NextResponse.json({
    data: quote,
    message: 'Quote selected successfully',
  });
});

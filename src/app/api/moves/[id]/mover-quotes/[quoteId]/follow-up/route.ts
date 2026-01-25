import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();
const moverQuoteService = factory.getFullserviceMoverQuoteService();

type RouteParams = { id: string; quoteId: string };

// POST /api/moves/[id]/mover-quotes/[quoteId]/follow-up - Request follow-up from mover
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
    phone?: string;
    email?: string;
    preferredTime?: string;
  }>(request);

  const contactInfo = parsed.success ? parsed.data : undefined;

  const quote = await moverQuoteService.requestFollowUp(params!.quoteId, contactInfo);
  if (!quote) {
    return NextResponse.json({ error: 'Failed to request follow-up' }, { status: 500 });
  }

  return NextResponse.json({
    data: quote,
    message: 'Follow-up request submitted successfully. The mover will contact you soon.',
  });
});

// PATCH /api/moves/[id]/mover-quotes/[quoteId]/follow-up - Mark follow-up as completed
export const PATCH = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  // Verify quote exists and belongs to this project
  const existingQuote = await moverQuoteService.getQuote(params!.quoteId);
  if (!existingQuote || existingQuote.projectId !== params!.id) {
    return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  }

  const quote = await moverQuoteService.completeFollowUp(params!.quoteId);
  if (!quote) {
    return NextResponse.json({ error: 'Failed to complete follow-up' }, { status: 500 });
  }

  return NextResponse.json({
    data: quote,
    message: 'Follow-up marked as completed',
  });
});

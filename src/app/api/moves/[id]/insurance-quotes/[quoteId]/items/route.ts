import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();
const movingInsuranceService = factory.getMovingInsuranceService();

type RouteParams = { id: string; quoteId: string };

// GET /api/moves/[id]/insurance-quotes/[quoteId]/items - Get insured items list
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const quote = await movingInsuranceService.getQuote(params!.quoteId);

  if (!quote || quote.projectId !== params!.id) {
    return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  }

  const itemsList = await movingInsuranceService.generateInsuredItemsList(params!.quoteId);

  if (!itemsList) {
    return NextResponse.json({ error: 'Failed to generate items list' }, { status: 500 });
  }

  return NextResponse.json({
    data: itemsList,
  });
});

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();
const movingLaborService = factory.getMovingLaborService();

type RouteParams = { id: string };

// GET /api/moves/[id]/labor-quotes - Get labor quotes for a project
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  // Get existing quotes with estimation
  const comparison = await movingLaborService.getQuoteComparison(userId, params!.id);

  if (!comparison || !comparison.hasQuotes) {
    // No quotes yet - return estimation only
    const estimation = await movingLaborService.estimateLaborHours({
      userId,
      projectId: params!.id,
    });
    return NextResponse.json({
      data: {
        projectId: params!.id,
        estimation,
        quotes: [],
        cheapestQuote: null,
        hasQuotes: false,
      },
    });
  }

  return NextResponse.json({
    data: comparison,
  });
});

// POST /api/moves/[id]/labor-quotes - Fetch new quotes from providers
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{
    moveDate?: string;
    zipCode?: string;
    serviceType?: 'loading' | 'unloading' | 'full_move' | 'packing';
  }>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Use project move date if not specified
  const moveDate = body.moveDate
    ? new Date(body.moveDate)
    : ownership.resource.moveDate
      ? new Date(ownership.resource.moveDate)
      : new Date();

  // Fetch quotes from providers
  const comparison = await movingLaborService.fetchQuotes({
    projectId: params!.id,
    userId,
    moveDate,
    zipCode: body.zipCode,
    serviceType: body.serviceType,
  });

  return NextResponse.json({
    data: comparison,
  });
});

// DELETE /api/moves/[id]/labor-quotes - Delete all quotes for a project
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  await movingLaborService.deleteQuotes(params!.id);

  return NextResponse.json({ success: true, message: 'Quotes deleted successfully' });
});

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();
const moverQuoteService = factory.getFullserviceMoverQuoteService();

type RouteParams = { id: string };

// GET /api/moves/[id]/mover-quotes - Get full-service mover quotes for a project
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  // Get existing quotes with manifest
  const comparison = await moverQuoteService.getQuoteComparison(userId, params!.id);

  if (!comparison || !comparison.hasQuotes) {
    // No quotes yet - return manifest only
    const manifest = await moverQuoteService.generateInventoryManifest(userId, params!.id);
    return NextResponse.json({
      data: {
        projectId: params!.id,
        manifest,
        quotes: [],
        cheapestQuote: null,
        bestRatedQuote: null,
        hasQuotes: false,
        moveType: 'local',
      },
    });
  }

  return NextResponse.json({
    data: comparison,
  });
});

// POST /api/moves/[id]/mover-quotes - Fetch new quotes from providers
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{
    moveDate?: string;
    fromZipCode?: string;
    toZipCode?: string;
    serviceLevel?: 'basic' | 'standard' | 'premium' | 'white_glove';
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
  const comparison = await moverQuoteService.fetchQuotes({
    projectId: params!.id,
    userId,
    moveDate,
    fromZipCode: body.fromZipCode,
    toZipCode: body.toZipCode,
    serviceLevel: body.serviceLevel,
  });

  return NextResponse.json({
    data: comparison,
  });
});

// DELETE /api/moves/[id]/mover-quotes - Delete all quotes for a project
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  await moverQuoteService.deleteQuotes(params!.id);

  return NextResponse.json({ success: true, message: 'Mover quotes deleted successfully' });
});

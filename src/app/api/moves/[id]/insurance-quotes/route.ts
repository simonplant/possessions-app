import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';
import { CoverageTier } from '@/db/schema';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();
const movingInsuranceService = factory.getMovingInsuranceService();

type RouteParams = { id: string };

// GET /api/moves/[id]/insurance-quotes - Get insurance quotes for a project
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  // Get existing quotes with coverage needs
  const comparison = await movingInsuranceService.getQuoteComparison(userId, params!.id);

  if (!comparison || !comparison.hasQuotes) {
    // No quotes yet - return coverage needs only
    const coverageNeeds = await movingInsuranceService.calculateCoverageNeeds(userId, params!.id);
    return NextResponse.json({
      data: {
        projectId: params!.id,
        coverageNeeds,
        quotes: [],
        cheapestQuote: null,
        bestCoverageQuote: null,
        hasQuotes: false,
      },
    });
  }

  return NextResponse.json({
    data: comparison,
  });
});

// POST /api/moves/[id]/insurance-quotes - Fetch new quotes from providers
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{
    coverageTier?: CoverageTier;
    coverageAmount?: number;
  }>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate coverage tier if provided
  const validTiers: CoverageTier[] = ['basic', 'standard', 'comprehensive', 'premium'];
  const coverageTier =
    body.coverageTier && validTiers.includes(body.coverageTier) ? body.coverageTier : undefined;

  // Validate coverage amount if provided
  const coverageAmount =
    typeof body.coverageAmount === 'number' && body.coverageAmount > 0
      ? body.coverageAmount
      : undefined;

  // Fetch quotes from providers
  const comparison = await movingInsuranceService.fetchQuotes({
    projectId: params!.id,
    userId,
    coverageTier,
    coverageAmount,
  });

  return NextResponse.json({
    data: comparison,
  });
});

// DELETE /api/moves/[id]/insurance-quotes - Delete all quotes for a project
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  await movingInsuranceService.deleteQuotes(params!.id);

  return NextResponse.json({ success: true, message: 'Insurance quotes deleted successfully' });
});

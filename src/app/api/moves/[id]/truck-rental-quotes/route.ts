import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();
const truckRentalQuoteService = factory.getTruckRentalQuoteService();

type RouteParams = { id: string };

// GET /api/moves/[id]/truck-rental-quotes - Get truck rental quotes for a project
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  // Get existing quotes with recommendation
  const comparison = await truckRentalQuoteService.getQuoteComparison(userId, params!.id);

  if (!comparison) {
    // No quotes yet - return recommendation only
    const recommendation = await truckRentalQuoteService.getRecommendedTruckSize(
      userId,
      params!.id
    );
    return NextResponse.json({
      data: {
        projectId: params!.id,
        recommendation,
        quotes: [],
        cheapestQuote: null,
        hasQuotes: false,
      },
    });
  }

  // comparison already has projectId, just add hasQuotes
  return NextResponse.json({
    data: {
      ...comparison,
      hasQuotes: true,
    },
  });
});

// POST /api/moves/[id]/truck-rental-quotes - Fetch new quotes from providers
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{
    pickupDate?: string;
    dropoffDate?: string;
    truckSize?: string;
    pickupZip?: string;
    dropoffZip?: string;
  }>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Use project move date if not specified
  const pickupDate = body.pickupDate
    ? new Date(body.pickupDate)
    : ownership.resource.moveDate
      ? new Date(ownership.resource.moveDate)
      : new Date();

  // Default dropoff to day after pickup
  const dropoffDate = body.dropoffDate
    ? new Date(body.dropoffDate)
    : new Date(pickupDate.getTime() + 24 * 60 * 60 * 1000);

  // Validate truck size if provided
  const validTruckSizes = ['10ft', '12ft', '15ft', '17ft', '20ft', '22ft', '26ft'] as const;
  const truckSize =
    body.truckSize && validTruckSizes.includes(body.truckSize as (typeof validTruckSizes)[number])
      ? (body.truckSize as (typeof validTruckSizes)[number])
      : undefined;

  // Fetch quotes from providers
  const comparison = await truckRentalQuoteService.fetchQuotes({
    projectId: params!.id,
    userId,
    pickupDate,
    dropoffDate,
    truckSize,
    pickupZip: body.pickupZip,
    dropoffZip: body.dropoffZip,
  });

  // comparison already has projectId, just add hasQuotes
  return NextResponse.json({
    data: {
      ...comparison,
      hasQuotes: comparison.quotes.length > 0,
    },
  });
});

// DELETE /api/moves/[id]/truck-rental-quotes - Delete all quotes for a project
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  await truckRentalQuoteService.deleteQuotes(params!.id);

  return NextResponse.json({ success: true, message: 'Quotes deleted successfully' });
});

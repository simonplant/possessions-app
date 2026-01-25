import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const truckRentalQuoteService = factory.getTruckRentalQuoteService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// GET /api/truck-rental-quotes/[id] - Get a specific quote
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const quote = await truckRentalQuoteService.getQuote(params!.id);
  if (!quote) {
    return ApiError.notFound('Quote');
  }

  // Verify ownership via project
  const project = await movingService.getProject(quote.projectId);
  if (!project || project.userId !== userId) {
    return ApiError.notFound('Quote');
  }

  return NextResponse.json({ data: quote });
});

// PUT /api/truck-rental-quotes/[id] - Select a quote
export const PUT = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const quote = await truckRentalQuoteService.getQuote(params!.id);
  if (!quote) {
    return ApiError.notFound('Quote');
  }

  // Verify ownership via project
  const project = await movingService.getProject(quote.projectId);
  if (!project || project.userId !== userId) {
    return ApiError.notFound('Quote');
  }

  const updated = await truckRentalQuoteService.selectQuote(params!.id);
  if (!updated) {
    return ApiError.internal('Failed to select quote');
  }

  return NextResponse.json({ data: updated });
});

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingLaborService = factory.getMovingLaborService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// GET /api/labor-quotes/[id] - Get a specific quote
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const quote = await movingLaborService.getQuote(params!.id);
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

// PUT /api/labor-quotes/[id] - Select a quote
export const PUT = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const quote = await movingLaborService.getQuote(params!.id);
  if (!quote) {
    return ApiError.notFound('Quote');
  }

  // Verify ownership via project
  const project = await movingService.getProject(quote.projectId);
  if (!project || project.userId !== userId) {
    return ApiError.notFound('Quote');
  }

  const updated = await movingLaborService.selectQuote(params!.id);
  if (!updated) {
    return ApiError.internal('Failed to select quote');
  }

  return NextResponse.json({ data: updated });
});

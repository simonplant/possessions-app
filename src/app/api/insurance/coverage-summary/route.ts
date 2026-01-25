import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();

// GET /api/insurance/coverage-summary - Get coverage summary from inventory
export const GET = withAuth(async (request, { userId }) => {
  const service = factory.getHomeInsuranceQuoteService();

  const summary = await service.generateCoverageSummary(userId);

  return NextResponse.json({ data: summary });
});

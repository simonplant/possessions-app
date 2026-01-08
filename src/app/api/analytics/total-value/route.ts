import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const analyticsService = factory.getAnalyticsService();

// GET /api/analytics/total-value - Calculate net worth and value distribution
export const GET = withAuth(async (_request, { userId }) => {
  const totalValue = await analyticsService.getTotalValue(userId);
  return NextResponse.json({ data: totalValue });
});

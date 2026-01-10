import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { TimeRange } from '@/services/analytics';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const analyticsService = factory.getAnalyticsService();

// GET /api/analytics/costs - Get cost breakdown and trends
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const range = (searchParams.get('range') || '3M') as TimeRange;

  const [monthlyCosts, costsByType, trends, efficiency] = await Promise.all([
    analyticsService.getMonthlyStorageCosts(userId),
    analyticsService.getCostsByBuildingType(userId),
    analyticsService.getCostTrends(userId, range),
    analyticsService.getCostEfficiency(userId),
  ]);

  return NextResponse.json({
    data: {
      monthly: monthlyCosts,
      byType: costsByType,
      trends,
      efficiency,
    },
  });
});

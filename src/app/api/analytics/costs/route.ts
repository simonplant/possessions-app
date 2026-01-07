import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { TimeRange } from '@/services/analytics';

/**
 * GET /api/analytics/costs?range=3M
 * Get cost breakdown and trends
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const range = (searchParams.get('range') || '3M') as TimeRange;

    const factory = ServiceFactory.getInstance();
    const analyticsService = factory.getAnalyticsService();

    const [monthlyCosts, costsByType, trends, efficiency] = await Promise.all([
      analyticsService.getMonthlyStorageCosts(session.user.id),
      analyticsService.getCostsByPropertyType(session.user.id),
      analyticsService.getCostTrends(session.user.id, range),
      analyticsService.getCostEfficiency(session.user.id),
    ]);

    return NextResponse.json({
      data: {
        monthly: monthlyCosts,
        byType: costsByType,
        trends,
        efficiency,
      },
    });
  } catch (error) {
    console.error('Error fetching cost analytics:', error);
    return NextResponse.json(
      { error: 'Failed to fetch cost analytics' },
      { status: 500 }
    );
  }
}

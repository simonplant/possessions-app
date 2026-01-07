import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/analytics/total-value
 * Calculate net worth and value distribution
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const factory = ServiceFactory.getInstance();
    const analyticsService = factory.getAnalyticsService();

    const totalValue = await analyticsService.getTotalValue(session.user.id);

    return NextResponse.json({ data: totalValue });
  } catch (error) {
    console.error('Error fetching total value:', error);
    return NextResponse.json(
      { error: 'Failed to fetch total value' },
      { status: 500 }
    );
  }
}

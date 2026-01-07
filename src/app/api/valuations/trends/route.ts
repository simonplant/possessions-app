import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

// Get value trends for user's portfolio
export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const months = searchParams.get('months');

    const factory = ServiceFactory.getInstance();
    const valuationService = factory.getValuationService();

    const [trends, portfolio, topAppreciating, topDepreciating] = await Promise.all([
      valuationService.getValueTrends(session.user.id, {
        months: months ? parseInt(months) : 12,
      }),
      valuationService.getTotalPortfolioValue(session.user.id),
      valuationService.getTopAppreciating(session.user.id, 5),
      valuationService.getTopDepreciating(session.user.id, 5),
    ]);

    return NextResponse.json({
      trends,
      portfolio,
      topAppreciating,
      topDepreciating,
    });
  } catch (error) {
    console.error('Error fetching value trends:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

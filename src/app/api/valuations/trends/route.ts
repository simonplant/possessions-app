import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const valuationService = factory.getValuationService();

// GET /api/valuations/trends - Get value trends for user's portfolio
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const months = searchParams.get('months');

  const [trends, portfolio, topAppreciating, topDepreciating] = await Promise.all([
    valuationService.getValueTrends(userId, {
      months: months ? parseInt(months) : 12,
    }),
    valuationService.getTotalPortfolioValue(userId),
    valuationService.getTopAppreciating(userId, 5),
    valuationService.getTopDepreciating(userId, 5),
  ]);

  return NextResponse.json({
    trends,
    portfolio,
    topAppreciating,
    topDepreciating,
  });
});

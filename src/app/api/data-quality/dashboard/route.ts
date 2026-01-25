import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { DataCurrencyService } from '@/services/data-currency';
import { withAuth } from '@/lib/api';

const dataCurrencyService = new DataCurrencyService(db);

// GET /api/data-quality/dashboard - Get comprehensive dashboard data
export const GET = withAuth(async (_request, { userId }) => {
  const [qualityScore, locationBreakdown, categoryBreakdown, scoreTrend, stalestItems] =
    await Promise.all([
      dataCurrencyService.getDataQualityScore(userId),
      dataCurrencyService.getQualityByLocation(userId),
      dataCurrencyService.getQualityByCategory(userId),
      dataCurrencyService.getScoreTrend(userId, 90),
      dataCurrencyService.getStalestHighValueItems(userId, 5),
    ]);

  return NextResponse.json({
    data: {
      qualityScore,
      locationBreakdown,
      categoryBreakdown,
      scoreTrend,
      stalestItems,
    },
  });
});

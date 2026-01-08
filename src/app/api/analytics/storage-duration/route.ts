import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const analyticsService = factory.getAnalyticsService();

// GET /api/analytics/storage-duration - Get storage duration metrics
export const GET = withAuth(async (_request, { userId }) => {
  const [longTermItems, durationByCategory] = await Promise.all([
    analyticsService.getLongTermStorageItems(userId),
    analyticsService.getStorageDurationByCategory(userId),
  ]);

  return NextResponse.json({
    data: {
      longTermStorage: longTermItems,
      byCategory: durationByCategory,
    },
  });
});

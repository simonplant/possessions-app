import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/analytics/storage-duration
 * Get storage duration metrics
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const factory = ServiceFactory.getInstance();
    const analyticsService = factory.getAnalyticsService();

    const [longTermItems, durationByCategory] = await Promise.all([
      analyticsService.getLongTermStorageItems(session.user.id),
      analyticsService.getStorageDurationByCategory(session.user.id),
    ]);

    return NextResponse.json({
      data: {
        longTermStorage: longTermItems,
        byCategory: durationByCategory,
      },
    });
  } catch (error) {
    console.error('Error fetching storage duration:', error);
    return NextResponse.json(
      { error: 'Failed to fetch storage duration' },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();

// GET /api/storage-finder/recommendation - Get storage size recommendation
export const GET = withAuth(async (request, { userId }) => {
  const storageFinderService = factory.getStorageFinderService();

  const { searchParams } = new URL(request.url);
  const locationId = searchParams.get('locationId');

  let recommendation;
  if (locationId) {
    recommendation = await storageFinderService.getStorageSizeForLocation(userId, locationId);
  } else {
    recommendation = await storageFinderService.getStorageSizeRecommendation(userId);
  }

  return NextResponse.json({
    data: recommendation,
  });
});

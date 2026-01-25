import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

// POST /api/storage-finder/quotes/[id]/convert - Record a reservation conversion
export const POST = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const storageFinderService = factory.getStorageFinderService();

  const quote = await storageFinderService.recordConversion(params!.id, userId);

  if (!quote) {
    return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  }

  return NextResponse.json({
    data: quote,
    message: 'Conversion recorded successfully',
  });
});

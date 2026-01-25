import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();

// POST /api/storage-finder/compare - Compare selected facilities
export const POST = withAuth(async (request, { userId }) => {
  const storageFinderService = factory.getStorageFinderService();

  const parsed = await parseJsonBody<{
    quoteIds: string[];
  }>(request);
  if (!parsed.success) return parsed.response;

  const { quoteIds } = parsed.data;

  if (!quoteIds || !Array.isArray(quoteIds) || quoteIds.length < 2) {
    return NextResponse.json(
      { error: 'At least 2 quote IDs are required for comparison' },
      { status: 400 }
    );
  }

  if (quoteIds.length > 5) {
    return NextResponse.json(
      { error: 'Maximum 5 quotes can be compared at once' },
      { status: 400 }
    );
  }

  const comparison = await storageFinderService.compareFacilities(userId, quoteIds);

  return NextResponse.json({
    data: comparison,
  });
});

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();

// GET /api/storage-finder/quotes - Get user's storage finder quotes
export const GET = withAuth(async (request, { userId }) => {
  const storageFinderService = factory.getStorageFinderService();

  const { searchParams } = new URL(request.url);
  const zipCode = searchParams.get('zipCode') || undefined;

  const quotes = await storageFinderService.getQuotes(userId, zipCode);

  return NextResponse.json({
    data: quotes,
    count: quotes.length,
  });
});

// DELETE /api/storage-finder/quotes - Delete user's quotes
export const DELETE = withAuth(async (request, { userId }) => {
  const storageFinderService = factory.getStorageFinderService();

  const { searchParams } = new URL(request.url);
  const zipCode = searchParams.get('zipCode') || undefined;

  await storageFinderService.deleteQuotes(userId, zipCode);

  return NextResponse.json({ success: true, message: 'Quotes deleted successfully' });
});

import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { DataCurrencyService } from '@/services/data-currency';
import { withAuth } from '@/lib/api';

const dataCurrencyService = new DataCurrencyService(db);

// GET /api/data-quality/duplicates - Get potential duplicate items
export const GET = withAuth(async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;
  const threshold = parseFloat(searchParams.get('threshold') || '0.8');

  const duplicates = await dataCurrencyService.detectDuplicates(userId, {
    threshold,
  });

  return NextResponse.json({
    data: {
      duplicates,
      totalGroups: duplicates.length,
    },
  });
});

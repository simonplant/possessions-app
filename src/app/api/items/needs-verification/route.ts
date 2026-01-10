import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { DataCurrencyService } from '@/services/data-currency';
import { withAuth } from '@/lib/api';

const dataCurrencyService = new DataCurrencyService(db);

// GET /api/items/needs-verification - Get items that need verification
export const GET = withAuth(async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;
  const limit = parseInt(searchParams.get('limit') || '20', 10);
  const minStaleness = parseInt(searchParams.get('minStaleness') || '30', 10);
  const buildingId = searchParams.get('buildingId') || undefined;

  const itemsNeedingVerification = await dataCurrencyService.getItemsNeedingVerification(userId, {
    limit,
    minStaleness,
    buildingId,
  });

  return NextResponse.json({
    items: itemsNeedingVerification,
    total: itemsNeedingVerification.length,
  });
});

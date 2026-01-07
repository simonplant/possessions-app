import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { DataCurrencyService } from '@/services/data-currency';

/**
 * GET /api/items/needs-verification
 * Get items that need verification, sorted by priority
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const limit = parseInt(searchParams.get('limit') || '20', 10);
    const minStaleness = parseInt(searchParams.get('minStaleness') || '30', 10);
    const propertyId = searchParams.get('propertyId') || undefined;

    const dataCurrencyService = new DataCurrencyService(db);
    const itemsNeedingVerification = await dataCurrencyService.getItemsNeedingVerification(
      session.user.id,
      {
        limit,
        minStaleness,
        propertyId,
      }
    );

    return NextResponse.json({
      items: itemsNeedingVerification,
      total: itemsNeedingVerification.length,
    });
  } catch (error) {
    console.error('Error fetching items needing verification:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

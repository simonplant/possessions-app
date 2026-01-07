import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { DataCurrencyService } from '@/services/data-currency';

/**
 * GET /api/data-quality/duplicates
 * Get potential duplicate items for the user
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const threshold = parseFloat(searchParams.get('threshold') || '0.8');

    const dataCurrencyService = new DataCurrencyService(db);
    const duplicates = await dataCurrencyService.detectDuplicates(session.user.id, {
      threshold,
    });

    return NextResponse.json({
      duplicates,
      totalGroups: duplicates.length,
    });
  } catch (error) {
    console.error('Error detecting duplicates:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

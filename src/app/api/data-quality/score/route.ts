import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { DataCurrencyService } from '@/services/data-currency';

/**
 * GET /api/data-quality/score
 * Get overall data quality score for the user
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const dataCurrencyService = new DataCurrencyService(db);
    const qualityScore = await dataCurrencyService.getDataQualityScore(session.user.id);

    return NextResponse.json(qualityScore);
  } catch (error) {
    console.error('Error fetching data quality score:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

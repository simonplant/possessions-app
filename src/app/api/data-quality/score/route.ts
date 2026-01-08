import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { DataCurrencyService } from '@/services/data-currency';
import { withAuth } from '@/lib/api';

const dataCurrencyService = new DataCurrencyService(db);

// GET /api/data-quality/score - Get data quality score
export const GET = withAuth(async (_request, { userId }) => {
  const qualityScore = await dataCurrencyService.getDataQualityScore(userId);
  return NextResponse.json(qualityScore);
});

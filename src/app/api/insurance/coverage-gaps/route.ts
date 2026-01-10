import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const insuranceService = factory.getInsuranceService();

// GET /api/insurance/coverage-gaps - Get items not covered by insurance
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const minValue = searchParams.get('minValue');

  const [gaps, replacementCost] = await Promise.all([
    insuranceService.getCoverageGaps(userId, {
      minValue: minValue ? parseFloat(minValue) : 100,
    }),
    insuranceService.calculateReplacementCost(userId),
  ]);

  return NextResponse.json({
    data: {
      uncoveredItems: gaps,
      replacementCost,
    },
  });
});

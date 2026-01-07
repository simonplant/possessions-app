import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

// Get items that are not covered by insurance
export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const minValue = searchParams.get('minValue');

    const factory = ServiceFactory.getInstance();
    const insuranceService = factory.getInsuranceService();

    const [gaps, replacementCost] = await Promise.all([
      insuranceService.getCoverageGaps(session.user.id, {
        minValue: minValue ? parseFloat(minValue) : 100,
      }),
      insuranceService.calculateReplacementCost(session.user.id),
    ]);

    return NextResponse.json({
      uncoveredItems: gaps,
      replacementCost,
    });
  } catch (error) {
    console.error('Error fetching coverage gaps:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

// Generate insurance inventory report
export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const propertyId = searchParams.get('propertyId');
    const categoryFilter = searchParams.get('category');
    const minValue = searchParams.get('minValue');
    const policyId = searchParams.get('policyId');

    const factory = ServiceFactory.getInstance();
    const insuranceService = factory.getInsuranceService();

    const report = await insuranceService.generateInventoryReport(session.user.id, {
      propertyId: propertyId || undefined,
      categoryFilter: categoryFilter || undefined,
      minValue: minValue ? parseFloat(minValue) : undefined,
      policyId: policyId || undefined,
    });

    return NextResponse.json({ report });
  } catch (error) {
    console.error('Error generating insurance report:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

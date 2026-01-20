import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const insuranceService = factory.getInsuranceService();

// GET /api/insurance/report - Generate insurance inventory report
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const locationId = searchParams.get('locationId');
  const categoryFilter = searchParams.get('category');
  const minValue = searchParams.get('minValue');
  const policyId = searchParams.get('policyId');

  const report = await insuranceService.generateInventoryReport(userId, {
    locationId: locationId || undefined,
    categoryFilter: categoryFilter || undefined,
    minValue: minValue ? parseFloat(minValue) : undefined,
    policyId: policyId || undefined,
  });

  return NextResponse.json({ data: report });
});

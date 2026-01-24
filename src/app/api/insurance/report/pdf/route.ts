import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const insuranceService = factory.getInsuranceService();

/**
 * GET /api/insurance/report/pdf - Generate insurance-ready PDF report
 * PRD Feature: H1-001 Insurance Report
 *
 * Query Parameters:
 * - groupBy: 'location' | 'category' (default: 'location')
 * - locationId: Filter by specific location
 * - category: Filter by category
 * - minValue: Minimum item value
 * - policyId: Filter by insurance policy
 */
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const groupBy = (searchParams.get('groupBy') as 'location' | 'category') || 'location';
  const locationId = searchParams.get('locationId');
  const categoryFilter = searchParams.get('category');
  const minValue = searchParams.get('minValue');
  const policyId = searchParams.get('policyId');

  // Validate groupBy parameter
  if (groupBy !== 'location' && groupBy !== 'category') {
    return ApiError.badRequest('Invalid groupBy parameter. Must be "location" or "category".');
  }

  // Build options
  const options = {
    userId,
    groupBy,
    locationId: locationId || undefined,
    categoryFilter: categoryFilter || undefined,
    minValue: minValue ? parseFloat(minValue) : undefined,
    policyId: policyId || undefined,
  };

  // Check if PDF can be generated (limit to 1000 items)
  const validation = await insuranceService.canGenerateInsurancePDF(userId, options);
  if (!validation.canGenerate) {
    return ApiError.badRequest(validation.reason || 'Unable to generate insurance PDF');
  }

  // Generate PDF report
  const pdfBuffer = await insuranceService.generateInsurancePDF(options);

  // Return PDF with appropriate headers
  return new NextResponse(pdfBuffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="insurance-inventory-${new Date().toISOString().split('T')[0]}.pdf"`,
    },
  });
});

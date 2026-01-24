import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const coverageGapService = factory.getCoverageGapService();

/**
 * GET /api/insurance/coverage-gap-report/export
 * Export coverage gap report for insurance discussions
 * H3-001: Gap report exportable for insurance discussions
 *
 * Query params:
 * - threshold: minimum value to consider (default: 500)
 * - format: 'json' | 'csv' (default: 'csv')
 */
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const threshold = searchParams.get('threshold');
  const format = (searchParams.get('format') as 'json' | 'csv') || 'csv';

  const result = await coverageGapService.exportReport(userId, {
    threshold: threshold ? parseFloat(threshold) : undefined,
    format,
  });

  return new NextResponse(result.data, {
    headers: {
      'Content-Type': result.mimeType,
      'Content-Disposition': `attachment; filename="${result.filename}"`,
    },
  });
});

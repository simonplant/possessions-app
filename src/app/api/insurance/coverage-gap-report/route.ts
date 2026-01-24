import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const coverageGapService = factory.getCoverageGapService();

/**
 * GET /api/insurance/coverage-gap-report
 * Get detailed coverage gap report for high-value items
 * H3-001: Coverage gap check - Flag items missing documentation
 *
 * Query params:
 * - threshold: minimum value to consider (default: 500)
 * - includeInsured: include items that have insurance (default: false)
 */
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const threshold = searchParams.get('threshold');
  const includeInsured = searchParams.get('includeInsured') === 'true';

  const report = await coverageGapService.getCoverageGaps(userId, {
    threshold: threshold ? parseFloat(threshold) : undefined,
    includeInsured,
  });

  return NextResponse.json({ data: report });
});

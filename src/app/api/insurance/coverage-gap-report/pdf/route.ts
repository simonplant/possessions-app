import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const coverageGapService = factory.getCoverageGapService();

/**
 * GET /api/insurance/coverage-gap-report/pdf
 * Generate PDF checklist for coverage gap report
 * AI-REC-002: Report exportable as checklist PDF
 *
 * Query params:
 * - threshold: minimum value to consider (default: 500)
 */
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const threshold = searchParams.get('threshold');

  const pdfBuffer = await coverageGapService.generateGapChecklistPDF(userId, {
    threshold: threshold ? parseFloat(threshold) : undefined,
  });

  return new NextResponse(pdfBuffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="insurance-gap-checklist-${new Date().toISOString().slice(0, 10)}.pdf"`,
    },
  });
});

import { NextRequest, NextResponse } from 'next/server';
import { logWarning } from '@/lib/error-logger';

/**
 * CSP Violation Report
 * Browsers send these automatically when Content-Security-Policy is violated
 * @see https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP#violation_report_syntax
 */
interface CspViolationReport {
  'csp-report': {
    /** The URI of the document where the violation occurred */
    'document-uri': string;
    /** The directive that was violated */
    'violated-directive': string;
    /** The effective directive that was violated */
    'effective-directive': string;
    /** The full policy that was violated */
    'original-policy': string;
    /** The URI of the resource that was blocked */
    'blocked-uri': string;
    /** HTTP status code of the blocked resource (if applicable) */
    'status-code': number;
    /** The referrer of the document */
    referrer?: string;
    /** The script sample that caused the violation (if applicable) */
    'script-sample'?: string;
    /** Source file where violation occurred */
    'source-file'?: string;
    /** Line number in source file */
    'line-number'?: number;
    /** Column number in source file */
    'column-number'?: number;
  };
}

/**
 * POST /api/csp-report
 *
 * Receives Content-Security-Policy violation reports from browsers.
 * Reports are logged for monitoring and debugging purposes.
 *
 * This endpoint is called automatically by browsers when the CSP
 * report-uri directive is set.
 */
export async function POST(request: NextRequest) {
  try {
    // CSP reports are sent as application/csp-report or application/json
    const contentType = request.headers.get('content-type') || '';

    if (
      !contentType.includes('application/csp-report') &&
      !contentType.includes('application/json')
    ) {
      return NextResponse.json({ error: 'Invalid content type' }, { status: 400 });
    }

    const body = (await request.json()) as CspViolationReport;
    const report = body['csp-report'];

    if (!report) {
      return NextResponse.json({ error: 'Invalid CSP report format' }, { status: 400 });
    }

    // Log the CSP violation for monitoring
    logWarning(`CSP violation: ${report['violated-directive']}`, {
      route: '/api/csp-report',
      userAction: 'csp-violation',
      metadata: {
        documentUri: report['document-uri'],
        violatedDirective: report['violated-directive'],
        effectiveDirective: report['effective-directive'],
        blockedUri: report['blocked-uri'],
        sourceFile: report['source-file'],
        lineNumber: report['line-number'],
        columnNumber: report['column-number'],
        scriptSample: report['script-sample'],
      },
    });

    // Return 204 No Content (standard response for report endpoints)
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    // Log parsing errors but still return success to avoid browser retries
    logWarning('Failed to parse CSP report', {
      route: '/api/csp-report',
      userAction: 'csp-violation',
      metadata: { error: error instanceof Error ? error.message : 'Unknown error' },
    });

    return new NextResponse(null, { status: 204 });
  }
}

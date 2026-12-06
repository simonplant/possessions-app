/**
 * Tests for CSP Report API endpoint
 *
 * This endpoint receives Content-Security-Policy violation reports from browsers.
 */

import { POST } from '../route';
import { NextRequest } from 'next/server';
import * as errorLogger from '@/lib/error-logger';

// Mock the error logger
jest.mock('@/lib/error-logger', () => ({
  logWarning: jest.fn(),
}));

const mockLogWarning = errorLogger.logWarning as jest.Mock;

function createMockRequest(
  body: unknown,
  contentType: string = 'application/csp-report'
): NextRequest {
  return new NextRequest('http://localhost:3000/api/csp-report', {
    method: 'POST',
    headers: {
      'content-type': contentType,
    },
    body: JSON.stringify(body),
  });
}

describe('POST /api/csp-report', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('accepts valid CSP violation report', async () => {
    const report = {
      'csp-report': {
        'document-uri': 'https://example.com/page',
        'violated-directive': 'script-src',
        'effective-directive': 'script-src',
        'original-policy': "default-src 'self'; script-src 'self'",
        'blocked-uri': 'https://evil.com/script.js',
        'status-code': 0,
      },
    };

    const request = createMockRequest(report);
    const response = await POST(request);

    expect(response.status).toBe(204);
    expect(mockLogWarning).toHaveBeenCalledWith(
      'CSP violation: script-src',
      expect.objectContaining({
        route: '/api/csp-report',
        userAction: 'csp-violation',
        metadata: expect.objectContaining({
          documentUri: 'https://example.com/page',
          violatedDirective: 'script-src',
          blockedUri: 'https://evil.com/script.js',
        }),
      })
    );
  });

  it('accepts report with application/json content type', async () => {
    const report = {
      'csp-report': {
        'document-uri': 'https://example.com/',
        'violated-directive': 'style-src',
        'effective-directive': 'style-src',
        'original-policy': "style-src 'self'",
        'blocked-uri': 'inline',
        'status-code': 0,
      },
    };

    const request = createMockRequest(report, 'application/json');
    const response = await POST(request);

    expect(response.status).toBe(204);
    expect(mockLogWarning).toHaveBeenCalled();
  });

  it('logs additional report fields when present', async () => {
    const report = {
      'csp-report': {
        'document-uri': 'https://example.com/page',
        'violated-directive': 'script-src',
        'effective-directive': 'script-src',
        'original-policy': "script-src 'self'",
        'blocked-uri': 'eval',
        'status-code': 0,
        'source-file': 'https://example.com/app.js',
        'line-number': 42,
        'column-number': 10,
        'script-sample': 'eval("malicious code")',
      },
    };

    const request = createMockRequest(report);
    const response = await POST(request);

    expect(response.status).toBe(204);
    expect(mockLogWarning).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        metadata: expect.objectContaining({
          sourceFile: 'https://example.com/app.js',
          lineNumber: 42,
          columnNumber: 10,
          scriptSample: 'eval("malicious code")',
        }),
      })
    );
  });

  it('rejects invalid content type', async () => {
    const request = createMockRequest({}, 'text/plain');
    const response = await POST(request);

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe('Invalid content type');
  });

  it('rejects malformed report without csp-report key', async () => {
    const report = {
      'document-uri': 'https://example.com/',
      'violated-directive': 'script-src',
    };

    const request = createMockRequest(report);
    const response = await POST(request);

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe('Invalid CSP report format');
  });

  it('handles JSON parse errors gracefully', async () => {
    const request = new NextRequest('http://localhost:3000/api/csp-report', {
      method: 'POST',
      headers: {
        'content-type': 'application/csp-report',
      },
      body: 'not valid json',
    });

    const response = await POST(request);

    // Should return 204 to avoid browser retries
    expect(response.status).toBe(204);
    expect(mockLogWarning).toHaveBeenCalledWith(
      'Failed to parse CSP report',
      expect.objectContaining({
        route: '/api/csp-report',
      })
    );
  });
});

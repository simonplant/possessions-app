import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api/middleware';

/**
 * A/B Test API
 * INTEG-001: A/B testing of integration placements
 *
 * GET /api/integrations/ab-test?placement={placement} - Get variant for a placement
 * POST /api/integrations/ab-test - Get or assign variant for a specific test
 */

const factory = ServiceFactory.getInstance();
const integrationService = factory.getIntegrationService();

// GET /api/integrations/ab-test - Get variant for a placement
export const GET = withAuth(async (request: NextRequest, { userId }) => {
  const { searchParams } = new URL(request.url);
  const placement = searchParams.get('placement');

  if (!placement) {
    return ApiError.badRequest('placement query parameter is required');
  }

  // Find running test for this placement
  const test = await integrationService.getTestForPlacement(placement);

  if (!test) {
    // No test running for this placement, return control
    return NextResponse.json({
      data: {
        testId: null,
        variant: 'control',
        config: null,
      },
    });
  }

  // Get or assign variant
  const variant = await integrationService.getOrAssignVariant(test.id, userId);

  // Get variant config from test's variants field
  const variants = test.variants as Record<string, { enabled: boolean; config: Record<string, unknown> }> | null;
  const config = variants?.[variant]?.config ?? null;

  return NextResponse.json({
    data: {
      testId: test.id,
      variant,
      config,
    },
  });
});

// POST /api/integrations/ab-test - Get or assign variant for specific test
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    testId: string;
  }>(request);

  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  if (!body.testId || typeof body.testId !== 'string') {
    return ApiError.badRequest('testId is required');
  }

  // Get the test
  const test = await integrationService.getAbTest(body.testId);

  if (!test) {
    return ApiError.notFound('Test not found');
  }

  if (test.status !== 'running') {
    return NextResponse.json({
      data: {
        testId: test.id,
        variant: 'control',
        config: null,
      },
      message: 'Test is not currently running',
    });
  }

  // Get or assign variant
  const variant = await integrationService.getOrAssignVariant(test.id, userId);

  // Get variant config from test's variants field
  const variants = test.variants as Record<string, { enabled: boolean; config: Record<string, unknown> }> | null;
  const config = variants?.[variant]?.config ?? null;

  return NextResponse.json({
    data: {
      testId: test.id,
      variant,
      config,
    },
  });
});

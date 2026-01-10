import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const insuranceService = factory.getInsuranceService();

type RouteParams = { id: string };

// GET /api/insurance/policies/[id] - Get a specific policy
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const policy = await insuranceService.getPolicy(params!.id, userId);

  if (!policy) {
    return ApiError.notFound('Policy');
  }

  return NextResponse.json({ data: policy });
});

// PATCH /api/insurance/policies/[id] - Update a policy
export const PATCH = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const policy = await insuranceService.updatePolicy(params!.id, userId, {
    name: body.name as string | undefined,
    provider: body.provider as string | undefined,
    policyNumber: body.policyNumber as string | undefined,
    coverageAmount: body.coverageAmount ? parseFloat(body.coverageAmount as string) : undefined,
    deductible: body.deductible ? parseFloat(body.deductible as string) : undefined,
    premiumMonthly: body.premiumMonthly ? parseFloat(body.premiumMonthly as string) : undefined,
    startDate: body.startDate as string | undefined,
    renewalDate: body.renewalDate as string | undefined,
    notes: body.notes as string | undefined,
  });

  if (!policy) {
    return ApiError.notFound('Policy');
  }

  return NextResponse.json({ data: policy });
});

// DELETE /api/insurance/policies/[id] - Delete a policy
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  await insuranceService.deletePolicy(params!.id, userId);
  return NextResponse.json({ success: true });
});

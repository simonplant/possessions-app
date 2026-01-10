import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const insuranceService = factory.getInsuranceService();

// GET /api/insurance/policies - Get all insurance policies
export const GET = withAuth(async (_request, { userId }) => {
  const policies = await insuranceService.getUserPolicies(userId);
  return NextResponse.json({ data: policies });
});

// POST /api/insurance/policies - Create a new policy
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  if (!body.name) {
    return ApiError.badRequest('Policy name is required');
  }

  const policy = await insuranceService.createPolicy(userId, {
    name: body.name as string,
    provider: body.provider as string | undefined,
    policyNumber: body.policyNumber as string | undefined,
    coverageAmount: body.coverageAmount ? parseFloat(body.coverageAmount as string) : undefined,
    deductible: body.deductible ? parseFloat(body.deductible as string) : undefined,
    premiumMonthly: body.premiumMonthly ? parseFloat(body.premiumMonthly as string) : undefined,
    startDate: body.startDate as string | undefined,
    renewalDate: body.renewalDate as string | undefined,
    notes: body.notes as string | undefined,
  });

  return NextResponse.json({ data: policy }, { status: 201 });
});

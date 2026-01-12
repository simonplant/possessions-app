import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { safeParseFloatOptional } from '@/lib/validation';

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

  // Validate optional numeric fields
  const coverageResult = safeParseFloatOptional(body.coverageAmount, {
    fieldName: 'coverageAmount',
    min: 0,
    allowNegative: false,
  });
  if (coverageResult && !coverageResult.success) {
    return ApiError.badRequest(coverageResult.error);
  }

  const deductibleResult = safeParseFloatOptional(body.deductible, {
    fieldName: 'deductible',
    min: 0,
    allowNegative: false,
  });
  if (deductibleResult && !deductibleResult.success) {
    return ApiError.badRequest(deductibleResult.error);
  }

  const premiumResult = safeParseFloatOptional(body.premiumMonthly, {
    fieldName: 'premiumMonthly',
    min: 0,
    allowNegative: false,
  });
  if (premiumResult && !premiumResult.success) {
    return ApiError.badRequest(premiumResult.error);
  }

  const policy = await insuranceService.createPolicy(userId, {
    name: body.name as string,
    provider: body.provider as string | undefined,
    policyNumber: body.policyNumber as string | undefined,
    coverageAmount: coverageResult?.value,
    deductible: deductibleResult?.value,
    premiumMonthly: premiumResult?.value,
    startDate: body.startDate as string | undefined,
    renewalDate: body.renewalDate as string | undefined,
    notes: body.notes as string | undefined,
  });

  return NextResponse.json({ data: policy }, { status: 201 });
});

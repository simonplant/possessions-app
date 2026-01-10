import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const householdService = factory.getHouseholdService();

/**
 * GET /api/households - Get all households the user belongs to
 */
export const GET = withAuth(async (_request, { userId }) => {
  const result = await householdService.getUserHouseholds(userId);

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data });
});

/**
 * POST /api/households - Create a new household
 */
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{ name: string }>(request);
  if (!parsed.success) return parsed.response;

  const { name } = parsed.data;

  if (!name?.trim()) {
    return ApiError.badRequest('Name is required');
  }

  const result = await householdService.createHousehold({
    userId,
    name,
  });

  if (!result.success) {
    if (result.validationErrors) {
      return NextResponse.json(
        { error: 'Validation failed', details: result.validationErrors },
        { status: 400 }
      );
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data }, { status: 201 });
});

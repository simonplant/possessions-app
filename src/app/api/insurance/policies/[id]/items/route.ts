import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api/middleware';

const factory = ServiceFactory.getInstance();
const insuranceService = factory.getInsuranceService();
const inventoryService = factory.getInventoryService();

// Assign an item to a policy
export const POST = withAuth<{ id: string }>(async (request, { userId }, params) => {
  const policyId = params?.id;
  if (!policyId) {
    return ApiError.badRequest('Policy ID is required');
  }

  const body = await request.json();

  if (!body.itemId) {
    return ApiError.badRequest('Item ID is required');
  }

  // Verify policy belongs to user
  const policy = await insuranceService.getPolicy(policyId, userId);
  if (!policy) {
    return ApiError.notFound('Policy');
  }

  // Verify item belongs to user
  const item = await inventoryService.getItem(body.itemId);
  if (!item || item.userId !== userId) {
    return ApiError.notFound('Item');
  }

  const assignment = await insuranceService.assignItemToPolicy({
    itemId: body.itemId,
    policyId,
    coveredValue: body.coveredValue ? parseFloat(body.coveredValue) : undefined,
    riderRequired: body.riderRequired,
    notes: body.notes,
  });

  return NextResponse.json({ data: assignment }, { status: 201 });
});

// Remove an item from a policy
export const DELETE = withAuth<{ id: string }>(async (request, { userId }, params) => {
  const policyId = params?.id;
  if (!policyId) {
    return ApiError.badRequest('Policy ID is required');
  }

  const { searchParams } = new URL(request.url);
  const itemId = searchParams.get('itemId');

  if (!itemId) {
    return ApiError.badRequest('Item ID is required');
  }

  // Verify policy belongs to user
  const policy = await insuranceService.getPolicy(policyId, userId);
  if (!policy) {
    return ApiError.notFound('Policy');
  }

  await insuranceService.deleteItemFromPolicy(itemId, policyId);

  return NextResponse.json({ success: true });
});

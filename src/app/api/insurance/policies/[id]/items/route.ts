import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';

// Assign an item to a policy
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: policyId } = await params;
    const body = await request.json();

    if (!body.itemId) {
      return NextResponse.json({ error: 'Item ID is required' }, { status: 400 });
    }

    const factory = ServiceFactory.getInstance();
    const insuranceService = factory.getInsuranceService();
    const inventoryService = factory.getInventoryService();

    // Verify policy belongs to user
    const policy = await insuranceService.getPolicy(policyId, session.user.id);
    if (!policy) {
      return NextResponse.json({ error: 'Policy not found' }, { status: 404 });
    }

    // Verify item belongs to user
    const item = await inventoryService.getItem(body.itemId);
    if (!item || item.userId !== session.user.id) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const assignment = await insuranceService.assignItemToPolicy({
      itemId: body.itemId,
      policyId,
      coveredValue: body.coveredValue ? parseFloat(body.coveredValue) : undefined,
      riderRequired: body.riderRequired,
      notes: body.notes,
    });

    return NextResponse.json({ assignment }, { status: 201 });
  } catch (error) {
    logError(error, { route: '/api/insurance/policies/[id]/items', userAction: 'assignItemToPolicy' });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Remove an item from a policy
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: policyId } = await params;
    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get('itemId');

    if (!itemId) {
      return NextResponse.json({ error: 'Item ID is required' }, { status: 400 });
    }

    const factory = ServiceFactory.getInstance();
    const insuranceService = factory.getInsuranceService();

    // Verify policy belongs to user
    const policy = await insuranceService.getPolicy(policyId, session.user.id);
    if (!policy) {
      return NextResponse.json({ error: 'Policy not found' }, { status: 404 });
    }

    await insuranceService.removeItemFromPolicy(itemId, policyId);

    return NextResponse.json({ success: true });
  } catch (error) {
    logError(error, { route: '/api/insurance/policies/[id]/items', userAction: 'removeItemFromPolicy' });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

// Get a specific policy with covered items
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const factory = ServiceFactory.getInstance();
    const insuranceService = factory.getInsuranceService();

    const policy = await insuranceService.getPolicy(id, session.user.id);

    if (!policy) {
      return NextResponse.json({ error: 'Policy not found' }, { status: 404 });
    }

    return NextResponse.json({ policy });
  } catch (error) {
    console.error('Error fetching policy:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Update a policy
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();

    const factory = ServiceFactory.getInstance();
    const insuranceService = factory.getInsuranceService();

    const policy = await insuranceService.updatePolicy(id, session.user.id, {
      name: body.name,
      provider: body.provider,
      policyNumber: body.policyNumber,
      coverageAmount: body.coverageAmount ? parseFloat(body.coverageAmount) : undefined,
      deductible: body.deductible ? parseFloat(body.deductible) : undefined,
      premiumMonthly: body.premiumMonthly ? parseFloat(body.premiumMonthly) : undefined,
      startDate: body.startDate,
      renewalDate: body.renewalDate,
      notes: body.notes,
    });

    if (!policy) {
      return NextResponse.json({ error: 'Policy not found' }, { status: 404 });
    }

    return NextResponse.json({ policy });
  } catch (error) {
    console.error('Error updating policy:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Delete a policy
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const factory = ServiceFactory.getInstance();
    const insuranceService = factory.getInsuranceService();

    await insuranceService.deletePolicy(id, session.user.id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting policy:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

// Get all insurance policies for user
export async function GET() {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const factory = ServiceFactory.getInstance();
    const insuranceService = factory.getInsuranceService();

    const policies = await insuranceService.getUserPolicies(session.user.id);

    return NextResponse.json({ policies });
  } catch (error) {
    console.error('Error fetching policies:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Create a new insurance policy
export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();

    if (!body.name) {
      return NextResponse.json({ error: 'Policy name is required' }, { status: 400 });
    }

    const factory = ServiceFactory.getInstance();
    const insuranceService = factory.getInsuranceService();

    const policy = await insuranceService.createPolicy(session.user.id, {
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

    return NextResponse.json({ policy }, { status: 201 });
  } catch (error) {
    console.error('Error creating policy:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

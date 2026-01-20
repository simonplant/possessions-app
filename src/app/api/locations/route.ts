import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const stripeService = factory.getStripeService();

// GET /api/locations - Get all locations for the current user
export const GET = withAuth(async (_request, { userId }) => {
  const locations = await inventoryService.getUserLocations(userId);
  return NextResponse.json({ data: locations });
});

// POST /api/locations - Create a new location
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // PAY-003: Check tier limit before creating location (property)
  const currentLocationCount = await inventoryService.getUserLocationCount(userId);
  const { allowed, limit, tier } = await stripeService.checkTierLimit(
    userId,
    'properties',
    currentLocationCount
  );

  if (!allowed) {
    return NextResponse.json(
      {
        error: 'Location limit reached',
        code: 'TIER_LIMIT_REACHED',
        details: {
          limitType: 'locations',
          currentCount: currentLocationCount,
          limit,
          tier,
        },
      },
      { status: 403 }
    );
  }

  const location = await inventoryService.createLocation({
    userId,
    name: body.name as string,
    type: body.type as string,
    address: body.address as string | undefined,
    notes: body.notes as string | undefined,
    monthlyCost: body.monthlyCost as string | undefined,
    costStartDate: body.costStartDate as string | undefined,
    // Storage unit specific fields (A3-001)
    facilityName: body.facilityName as string | undefined,
    unitNumber: body.unitNumber as string | undefined,
    accessCode: body.accessCode as string | undefined,
  });

  return NextResponse.json({ data: location }, { status: 201 });
});

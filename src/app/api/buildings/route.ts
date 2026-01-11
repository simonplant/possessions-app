import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const stripeService = factory.getStripeService();

// GET /api/buildings - Get all buildings for the current user
export const GET = withAuth(async (_request, { userId }) => {
  const buildings = await inventoryService.getUserBuildings(userId);
  return NextResponse.json({ data: buildings });
});

// POST /api/buildings - Create a new building
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // PAY-003: Check tier limit before creating building (property)
  const currentBuildingCount = await inventoryService.getUserBuildingCount(userId);
  const { allowed, limit, tier } = await stripeService.checkTierLimit(
    userId,
    'properties',
    currentBuildingCount
  );

  if (!allowed) {
    return NextResponse.json(
      {
        error: 'Property limit reached',
        code: 'TIER_LIMIT_REACHED',
        details: {
          limitType: 'properties',
          currentCount: currentBuildingCount,
          limit,
          tier,
        },
      },
      { status: 403 }
    );
  }

  const building = await inventoryService.createBuilding({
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

  return NextResponse.json({ data: building }, { status: 201 });
});

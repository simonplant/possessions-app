import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

// GET /api/storage-units - Get all storage units for the current user
export const GET = withAuth(async (_request, { userId }) => {
  const storageUnitService = factory.getStorageUnitService();
  const storageUnits = await storageUnitService.getUserStorageUnits(userId);
  return NextResponse.json({ data: storageUnits });
});

// POST /api/storage-units - Create a new storage unit
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields with field-level errors
  const missingFields: string[] = [];
  if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
    missingFields.push('name');
  }
  if (missingFields.length > 0) {
    return ApiError.badRequest('Missing required fields', missingFields);
  }

  const name = (body.name as string).trim();

  const inventoryService = factory.getInventoryService();
  const stripeService = factory.getStripeService();
  const storageUnitService = factory.getStorageUnitService();

  // Check for duplicate storage unit name for this user
  const existingUnits = await storageUnitService.getUserStorageUnits(userId);
  const duplicate = existingUnits.find(
    (unit) => unit.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    // SEC-009: Don't echo user input in error message
    return ApiError.conflict(
      'A storage unit with this name already exists',
      duplicate.id
    );
  }

  // Check tier limit before creating building (property)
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

  const storageUnit = await storageUnitService.createStorageUnit({
    userId,
    name,
    facilityName: body.facilityName as string | undefined,
    unitNumber: body.unitNumber as string | undefined,
    address: body.address as string | undefined,
    accessCode: body.accessCode as string | undefined,
    notes: body.notes as string | undefined,
    monthlyCost: body.monthlyCost as string | undefined,
    costStartDate: body.costStartDate as string | undefined,
  });

  return NextResponse.json({ data: storageUnit }, { status: 201 });
});

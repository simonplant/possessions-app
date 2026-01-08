import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// GET /api/properties - Get all properties for the current user
export const GET = withAuth(async (_request, { userId }) => {
  const properties = await inventoryService.getUserProperties(userId);
  return NextResponse.json({ data: properties });
});

// POST /api/properties - Create a new property
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const property = await inventoryService.createProperty({
    userId,
    name: body.name as string,
    type: body.type as string,
    address: body.address as string | undefined,
    notes: body.notes as string | undefined,
    monthlyCost: body.monthlyCost as string | undefined,
    costStartDate: body.costStartDate as string | undefined,
  });

  return NextResponse.json({ data: property }, { status: 201 });
});

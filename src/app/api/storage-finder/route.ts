import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();

// GET /api/storage-finder - Get storage size recommendation
export const GET = withAuth(async (_request, { userId }) => {
  const storageFinderService = factory.getStorageFinderService();
  const recommendation = await storageFinderService.getStorageSizeRecommendation(userId);

  return NextResponse.json({
    data: {
      recommendation,
    },
  });
});

// POST /api/storage-finder - Search for storage facilities
export const POST = withAuth(async (request, { userId }) => {
  const storageFinderService = factory.getStorageFinderService();

  const parsed = await parseJsonBody<{
    zipCode: string;
    radius?: number;
    unitSize?: string;
    features?: {
      climateControl?: boolean;
      driveUpAccess?: boolean;
      firstFloor?: boolean;
      security24hr?: boolean;
    };
    maxPrice?: number;
    moveInDate?: string;
  }>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  if (!body.zipCode) {
    return NextResponse.json(
      { error: 'zipCode is required' },
      { status: 400 }
    );
  }

  // Validate unit size if provided
  const validUnitSizes = ['5x5', '5x10', '5x15', '10x10', '10x15', '10x20', '10x25', '10x30'] as const;
  const unitSize =
    body.unitSize && validUnitSizes.includes(body.unitSize as (typeof validUnitSizes)[number])
      ? (body.unitSize as (typeof validUnitSizes)[number])
      : undefined;

  const results = await storageFinderService.searchFacilities({
    userId,
    zipCode: body.zipCode,
    radius: body.radius,
    unitSize,
    features: body.features,
    maxPrice: body.maxPrice,
    moveInDate: body.moveInDate ? new Date(body.moveInDate) : undefined,
  });

  return NextResponse.json({
    data: results,
  });
});

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

// Maximum items allowed per bulk operation (prevents memory exhaustion DoS)
const BULK_OPERATION_LIMIT = 1000;

interface BatchCreateRequest {
  imageData?: string;
  containerName?: string;
  containerType?: string;
  buildingId?: string;
  locationId?: string;
  items?: Array<{
    name: string;
    category?: string;
    subCategory?: string;
    quantity?: number;
    estimatedValue?: number;
    features?: string[];
  }>;
}

// POST /api/containers/batch-create - Create container with items from photo
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<BatchCreateRequest>(request);
  if (!parsed.success) return parsed.response;

  const {
    imageData,
    containerName,
    containerType,
    buildingId,
    locationId,
    items: providedItems,
  } = parsed.data;

  const factory = ServiceFactory.getInstance();
  const inventoryService = factory.getInventoryService();
  const visionService = factory.getVisionService();

  // Step 1: Analyze image for items (if not provided)
  let detectedItems = providedItems;

  if (!detectedItems && imageData) {
    detectedItems = await visionService.analyzeContainerContents(imageData, 'image/jpeg', {
      containerType,
      location: locationId ? 'specified location' : undefined,
    });
  }

  if (!detectedItems || detectedItems.length === 0) {
    return ApiError.badRequest('No items detected. Please provide items or a clearer photo.');
  }

  if (detectedItems.length > BULK_OPERATION_LIMIT) {
    return ApiError.badRequest(
      `Bulk operations are limited to ${BULK_OPERATION_LIMIT} items per request`
    );
  }

  // Step 2: Create container
  const container = await inventoryService.createContainer({
    userId,
    name: containerName || `Container ${new Date().toISOString().slice(0, 10)}`,
    type: containerType || 'box',
    currentBuildingId: buildingId,
    currentLocationId: locationId,
    isPacked: true,
  });

  // Step 3: Create all items and link to container
  const createdItems = [];
  for (const detectedItem of detectedItems) {
    const item = await inventoryService.createItemWithHistory({
      itemData: {
        userId,
        name: detectedItem.name,
        category: detectedItem.category,
        subCategory: detectedItem.subCategory,
        quantity: String(detectedItem.quantity || 1),
        value: String(detectedItem.estimatedValue || 0),
        currentBuildingId: buildingId,
        currentLocationId: locationId,
        currentContainerId: container.id,
        state: 'PACKED',
        notes: detectedItem.features?.join(', '),
      },
      actorId: userId,
    });

    createdItems.push(item);
  }

  return NextResponse.json(
    {
      data: {
        container,
        items: createdItems,
        detectedCount: detectedItems.length,
        createdCount: createdItems.length,
      },
    },
    { status: 201 }
  );
});

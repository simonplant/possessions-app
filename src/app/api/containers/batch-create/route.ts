import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * POST /api/containers/batch-create
 *
 * PHASE 1: Batch container creation from photo
 *
 * Workflow:
 * 1. Receive photo of container contents
 * 2. Analyze with Claude Vision API (multi-item detection)
 * 3. Create container
 * 4. Create all detected items
 * 5. Link items to container
 *
 * PRD: "Take one photo of open container contents, create container + all items in single operation"
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      imageData,
      containerName,
      containerType,
      propertyId,
      locationId,
      items: providedItems, // Optional: user can provide items directly (skip AI analysis)
    } = body;

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();
    const visionService = factory.getVisionService();

    // Step 1: Analyze image for items (if not provided)
    let detectedItems = providedItems;

    if (!detectedItems && imageData) {
      console.log('Analyzing container contents with Vision API...');
      detectedItems = await visionService.analyzeContainerContents(
        imageData,
        'image/jpeg',
        {
          containerType,
          location: locationId ? 'specified location' : undefined,
        }
      );

      console.log(`Vision API detected ${detectedItems.length} items`);
    }

    if (!detectedItems || detectedItems.length === 0) {
      return NextResponse.json(
        { error: 'No items detected. Please provide items or a clearer photo.' },
        { status: 400 }
      );
    }

    // Step 2: Create container
    const container = await inventoryService.createContainer({
      userId: session.user.id,
      name: containerName || `Container ${new Date().toISOString().slice(0, 10)}`,
      type: containerType || 'box',
      currentPropertyId: propertyId,
      currentLocationId: locationId,
      isPacked: true,
    });

    console.log(`Created container: ${container.id}`);

    // Step 3: Create all items and link to container
    const createdItems = [];
    for (const detectedItem of detectedItems) {
      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: session.user.id,
          name: detectedItem.name,
          category: detectedItem.category,
          subCategory: detectedItem.subCategory,
          quantity: String(detectedItem.quantity || 1),
          value: String(detectedItem.estimatedValue || 0),
          currentPropertyId: propertyId,
          currentLocationId: locationId,
          currentContainerId: container.id,
          state: 'PACKED',
          notes: detectedItem.features?.join(', '),
        },
        actorId: session.user.id,
      });

      createdItems.push(item);
    }

    console.log(`Created ${createdItems.length} items in container`);

    return NextResponse.json({
      data: {
        container,
        items: createdItems,
        detectedCount: detectedItems.length,
        createdCount: createdItems.length,
      },
    }, { status: 201 });

  } catch (error) {
    console.error('Error in batch-create:', error);
    return NextResponse.json(
      {
        error: 'Failed to create container and items',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

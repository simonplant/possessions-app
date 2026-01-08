import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and, inArray } from 'drizzle-orm';

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;
    const { action, itemIds, data } = await request.json();

    if (!action || !itemIds || !Array.isArray(itemIds) || itemIds.length === 0) {
      return NextResponse.json(
        { error: 'Action and itemIds are required' },
        { status: 400 }
      );
    }

    // Verify all items belong to the user
    const userItems = await db.query.items.findMany({
      where: and(
        eq(items.userId, userId),
        inArray(items.id, itemIds)
      ),
    });

    if (userItems.length !== itemIds.length) {
      return NextResponse.json(
        { error: 'Some items not found or unauthorized' },
        { status: 403 }
      );
    }

    let result;

    switch (action) {
      case 'delete':
        await db.delete(items).where(
          and(
            eq(items.userId, userId),
            inArray(items.id, itemIds)
          )
        );
        result = { deleted: itemIds.length };
        break;

      case 'updateState':
        if (!data?.status) {
          return NextResponse.json(
            { error: 'State is required for updateState action' },
            { status: 400 }
          );
        }
        await db.update(items)
          .set({ state: data.state, updatedAt: new Date() })
          .where(
            and(
              eq(items.userId, userId),
              inArray(items.id, itemIds)
            )
          );
        result = { updated: itemIds.length };
        break;

      case 'moveToLocation':
        if (!data?.locationType) {
          return NextResponse.json(
            { error: 'Location type is required for moveToLocation action' },
            { status: 400 }
          );
        }

        const updateData: Record<string, unknown> = { updatedAt: new Date() };

        if (data.locationType === 'location') {
          if (!data.locationId) {
            return NextResponse.json(
              { error: 'locationId is required for location' },
              { status: 400 }
            );
          }
          updateData.currentLocationId = data.locationId;
          updateData.currentContainerId = null;
          updateData.customLocation = null;
        } else if (data.locationType === 'container') {
          if (!data.containerId) {
            return NextResponse.json(
              { error: 'containerId is required for container' },
              { status: 400 }
            );
          }
          updateData.currentContainerId = data.containerId;
          updateData.currentLocationId = null;
          updateData.customLocation = null;
        } else if (data.locationType === 'custom') {
          if (!data.customLocation) {
            return NextResponse.json(
              { error: 'customLocation is required for custom location' },
              { status: 400 }
            );
          }
          updateData.customLocation = data.customLocation;
          updateData.currentLocationId = null;
          updateData.currentContainerId = null;
        }

        await db.update(items)
          .set(updateData)
          .where(
            and(
              eq(items.userId, userId),
              inArray(items.id, itemIds)
            )
          );
        result = { updated: itemIds.length };
        break;

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('Bulk operation error:', error);
    return NextResponse.json(
      { error: 'Failed to perform bulk operation' },
      { status: 500 }
    );
  }
}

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

      case 'updateStatus':
        if (!data?.status) {
          return NextResponse.json(
            { error: 'Status is required for updateStatus action' },
            { status: 400 }
          );
        }
        await db.update(items)
          .set({ status: data.status, updatedAt: new Date() })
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

        const updateData: any = { updatedAt: new Date() };

        if (data.locationType === 'room') {
          if (!data.roomId) {
            return NextResponse.json(
              { error: 'roomId is required for room location' },
              { status: 400 }
            );
          }
          updateData.roomId = data.roomId;
          updateData.boxId = null;
          updateData.customLocation = null;
        } else if (data.locationType === 'box') {
          if (!data.boxId) {
            return NextResponse.json(
              { error: 'boxId is required for box location' },
              { status: 400 }
            );
          }
          updateData.boxId = data.boxId;
          updateData.roomId = null;
          updateData.customLocation = null;
        } else if (data.locationType === 'custom') {
          if (!data.customLocation) {
            return NextResponse.json(
              { error: 'customLocation is required for custom location' },
              { status: 400 }
            );
          }
          updateData.customLocation = data.customLocation;
          updateData.roomId = null;
          updateData.boxId = null;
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

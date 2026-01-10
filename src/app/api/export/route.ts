import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { withAuth, ApiError } from '@/lib/api';

// GET /api/export - Export inventory as CSV or JSON
export const GET = withAuth(async (request, { userId }) => {
  const url = new URL(request.url);
  const format = url.searchParams.get('format') || 'csv';

  // Fetch all items with location relationships
  const userItems = (await db.query.items.findMany({
    where: eq(items.userId, userId),
    with: {
      currentBuilding: true,
      currentLocation: {
        with: { building: true },
      },
      currentContainer: {
        with: { currentBuilding: true },
      },
    },
    orderBy: (items, { desc }) => [desc(items.createdAt)],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  })) as any[];

  if (format === 'csv') {
    const headers = [
      'Name',
      'Description',
      'Category',
      'Sub-category',
      'Quantity',
      'Value',
      'Status',
      'Location Type',
      'Location',
      'Custom Location',
      'Notes',
      'Created Date',
    ];

    const rows = userItems.map((item) => {
      let locationType = '';
      let location = '';

      if (item.currentLocation) {
        locationType = 'Location';
        location = `${item.currentLocation.building?.name ?? item.currentBuilding?.name ?? 'Unknown'} - ${item.currentLocation.name}`;
      } else if (item.currentContainer) {
        locationType = 'Container';
        location = item.currentContainer.currentBuilding
          ? `${item.currentContainer.currentBuilding.name} - ${item.currentContainer.name}`
          : item.currentContainer.name;
      }

      return [
        item.name,
        item.description || '',
        item.category || '',
        item.subCategory || '',
        item.quantity || '',
        item.value || '',
        item.state,
        locationType,
        location,
        '', // customLocation removed
        item.notes || '',
        new Date(item.createdAt).toLocaleDateString(),
      ]
        .map((field) => `"${String(field).replace(/"/g, '""')}"`)
        .join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="inventory-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });
  } else if (format === 'json') {
    const exportData = {
      exportDate: new Date().toISOString(),
      totalItems: userItems.length,
      items: userItems.map((item) => ({
        name: item.name,
        description: item.description,
        category: item.category,
        subCategory: item.subCategory,
        quantity: item.quantity,
        value: item.value,
        state: item.state,
        location: item.currentLocation
          ? {
              type: 'location',
              building: item.currentLocation.building?.name ?? item.currentBuilding?.name,
              location: item.currentLocation.name,
            }
          : item.currentContainer
            ? {
                type: 'container',
                building: item.currentContainer.currentBuilding?.name || null,
                container: item.currentContainer.name,
              }
            : null,
        notes: item.notes,
        images: item.images,
        createdAt: item.createdAt,
      })),
    };

    return new NextResponse(JSON.stringify(exportData, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="inventory-${new Date().toISOString().split('T')[0]}.json"`,
      },
    });
  }

  return ApiError.badRequest('Invalid format');
});

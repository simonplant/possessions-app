import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq } from 'drizzle-orm';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;
    const url = new URL(request.url);
    const format = url.searchParams.get('format') || 'csv';

    // Fetch all items with location relationships
    const userItems = await db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        currentLocation: {
          with: { property: true },
        },
        currentContainer: {
          with: { property: true },
        },
      },
      orderBy: (items, { desc }) => [desc(items.createdAt)],
    });

    if (format === 'csv') {
      // Generate CSV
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
          location = `${item.currentLocation.property.name} - ${item.currentLocation.name}`;
        } else if (item.currentContainer) {
          locationType = 'Container';
          location = item.currentContainer.property
            ? `${item.currentContainer.property.name} - ${item.currentContainer.name}`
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
          item.customLocation || '',
          item.notes || '',
          new Date(item.createdAt).toLocaleDateString(),
        ].map(field => `"${String(field).replace(/"/g, '""')}"`).join(',');
      });

      const csv = [headers.join(','), ...rows].join('\n');

      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="inventory-${new Date().toISOString().split('T')[0]}.csv"`,
        },
      });
    } else if (format === 'json') {
      // Generate JSON export
      const exportData = {
        exportDate: new Date().toISOString(),
        totalItems: userItems.length,
        items: userItems.map(item => ({
          name: item.name,
          description: item.description,
          category: item.category,
          subCategory: item.subCategory,
          quantity: item.quantity,
          value: item.value,
          state: item.state,
          location: item.currentLocation
            ? { type: 'location', property: item.currentLocation.property.name, location: item.currentLocation.name }
            : item.currentContainer
            ? { type: 'container', property: item.currentContainer.property?.name || null, container: item.currentContainer.name }
            : null,
          customLocation: item.customLocation,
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

    return NextResponse.json({ error: 'Invalid format' }, { status: 400 });
  } catch (error) {
    console.error('Export error:', error);
    return NextResponse.json(
      { error: 'Failed to generate export' },
      { status: 500 }
    );
  }
}

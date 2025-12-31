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
        room: {
          with: { home: true },
        },
        box: {
          with: { storageUnit: true },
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

        if (item.room) {
          locationType = 'Home';
          location = `${item.room.home.name} - ${item.room.name}`;
        } else if (item.box) {
          locationType = 'Storage';
          location = `${item.box.storageUnit.name} - ${item.box.label}`;
        }

        return [
          item.name,
          item.description || '',
          item.category || '',
          item.subCategory || '',
          item.quantity || '',
          item.value || '',
          item.status,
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
          status: item.status,
          location: item.room
            ? { type: 'home', home: item.room.home.name, room: item.room.name }
            : item.box
            ? { type: 'storage', unit: item.box.storageUnit.name, box: item.box.label }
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

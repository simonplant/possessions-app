import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { withAuth, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

// Threshold for streaming export (items)
const STREAMING_THRESHOLD = 1000;

// GET /api/export - Export inventory as CSV, JSON, or PDF
export const GET = withAuth(async (request, { userId }) => {
  const url = new URL(request.url);
  const format = url.searchParams.get('format') || 'csv';

  if (format === 'csv') {
    const exportService = ServiceFactory.getInstance().getExportService();

    // Check item count to determine if streaming is needed
    const itemCount = await exportService.getItemCount(userId);

    if (itemCount > STREAMING_THRESHOLD) {
      // Use streaming for large exports
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          try {
            for await (const { chunk } of exportService.exportToCSVStream({ userId })) {
              controller.enqueue(encoder.encode(chunk));
            }
            controller.close();
          } catch (error) {
            controller.error(error);
          }
        },
      });

      return new NextResponse(stream, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="inventory-${new Date().toISOString().split('T')[0]}.csv"`,
          'Transfer-Encoding': 'chunked',
        },
      });
    } else {
      // Direct export for smaller inventories
      const csv = await exportService.exportToCSV({ userId });

      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="inventory-${new Date().toISOString().split('T')[0]}.csv"`,
        },
      });
    }
  } else if (format === 'pdf') {
    const pdfService = ServiceFactory.getInstance().getPDFReportService();

    // Check if PDF can be generated (limit to 1000 items)
    const validation = await pdfService.canGeneratePDF(userId);
    if (!validation.canGenerate) {
      return ApiError.badRequest(validation.reason || 'Unable to generate PDF');
    }

    // Generate PDF report
    const pdfBuffer = await pdfService.generatePDF({ userId });

    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="inventory-report-${new Date().toISOString().split('T')[0]}.pdf"`,
      },
    });
  } else if (format === 'json') {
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

    const exportData = {
      exportDate: new Date().toISOString(),
      totalItems: userItems.length,
      items: userItems.map((item) => ({
        id: item.id,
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
        purchaseDate: item.purchaseDate,
        purchasePrice: item.purchasePrice,
        currentValue: item.currentValue,
        lastVerifiedAt: item.lastVerifiedAt,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })),
    };

    return new NextResponse(JSON.stringify(exportData, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="inventory-${new Date().toISOString().split('T')[0]}.json"`,
      },
    });
  }

  return ApiError.badRequest('Invalid format. Supported: csv, json');
});

// GET /api/export/count - Get item count for progress estimation
export const HEAD = withAuth(async (request, { userId }) => {
  const exportService = ServiceFactory.getInstance().getExportService();
  const count = await exportService.getItemCount(userId);

  return new NextResponse(null, {
    headers: {
      'X-Total-Count': count.toString(),
    },
  });
});

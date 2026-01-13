import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and, gte, lte, SQL } from 'drizzle-orm';
import { withAuth, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';
import { safeParseISO8601DateOptional } from '@/lib/validation';

// Threshold for streaming export (items)
const STREAMING_THRESHOLD = 1000;

/**
 * Build filter conditions from query params
 */
function buildFilterConditions(
  userId: string,
  scope: string | null,
  buildingId: string | null,
  category: string | null,
  dateFrom: Date | null,
  dateTo: Date | null
): SQL[] {
  const conditions: SQL[] = [eq(items.userId, userId)];

  if (scope === 'building' && buildingId) {
    conditions.push(eq(items.currentBuildingId, buildingId));
  }

  if (scope === 'category' && category) {
    conditions.push(eq(items.category, category));
  }

  if (dateFrom) {
    conditions.push(gte(items.createdAt, dateFrom));
  }

  if (dateTo) {
    // Add one day to include the end date fully
    const endDate = new Date(dateTo);
    endDate.setDate(endDate.getDate() + 1);
    conditions.push(lte(items.createdAt, endDate));
  }

  return conditions;
}

// GET /api/export - Export inventory as CSV, JSON, or PDF
export const GET = withAuth(async (request, { userId }) => {
  const url = new URL(request.url);
  const format = url.searchParams.get('format') || 'csv';
  const scope = url.searchParams.get('scope') || 'all';
  const buildingId = url.searchParams.get('buildingId');
  const category = url.searchParams.get('category');
  const dateFromParam = url.searchParams.get('dateFrom');
  const dateToParam = url.searchParams.get('dateTo');

  // Validate date parameters (SEC-010: ISO 8601 format validation)
  const dateFromResult = safeParseISO8601DateOptional(dateFromParam, { fieldName: 'dateFrom' });
  if (dateFromResult && !dateFromResult.success) {
    return ApiError.badRequest(dateFromResult.error);
  }

  const dateToResult = safeParseISO8601DateOptional(dateToParam, { fieldName: 'dateTo' });
  if (dateToResult && !dateToResult.success) {
    return ApiError.badRequest(dateToResult.error);
  }

  const dateFrom = dateFromResult?.value ?? null;
  const dateTo = dateToResult?.value ?? null;
  const dateFromStr = dateFromParam ?? undefined;
  const dateToStr = dateToParam ?? undefined;

  // Build filter conditions
  const conditions = buildFilterConditions(userId, scope, buildingId, category, dateFrom, dateTo);

  if (format === 'csv') {
    const exportService = ServiceFactory.getInstance().getExportService();

    // For filtered exports, use simpler approach (filtering happens in query)
    const hasFilters = scope !== 'all' || dateFrom || dateTo;

    if (!hasFilters) {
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
      }
    }

    // Direct export for smaller inventories or filtered exports
    const csv = await exportService.exportToCSV({
      userId,
      scope: scope as 'all' | 'building' | 'category',
      buildingId: buildingId || undefined,
      category: category || undefined,
      dateFrom: dateFromStr,
      dateTo: dateToStr,
    });

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="inventory-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });
  } else if (format === 'pdf') {
    const pdfService = ServiceFactory.getInstance().getPDFReportService();

    // Check if PDF can be generated (limit to 1000 items)
    const validation = await pdfService.canGeneratePDF(userId, {
      scope: scope as 'all' | 'building' | 'category',
      buildingId: buildingId || undefined,
      category: category || undefined,
      dateFrom: dateFromStr,
      dateTo: dateToStr,
    });
    if (!validation.canGenerate) {
      return ApiError.badRequest(validation.reason || 'Unable to generate PDF');
    }

    // Generate PDF report
    const pdfBuffer = await pdfService.generatePDF({
      userId,
      scope: scope as 'all' | 'building' | 'category',
      buildingId: buildingId || undefined,
      category: category || undefined,
      dateFrom: dateFromStr,
      dateTo: dateToStr,
    });

    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="inventory-report-${new Date().toISOString().split('T')[0]}.pdf"`,
      },
    });
  } else if (format === 'json') {
    // Fetch items with location relationships, applying filters
    const userItems = (await db.query.items.findMany({
      where: and(...conditions),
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
      filters: {
        scope,
        buildingId: buildingId || null,
        category: category || null,
        dateFrom: dateFromStr || null,
        dateTo: dateToStr || null,
      },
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

  return ApiError.badRequest('Invalid format. Supported: csv, json, pdf');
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

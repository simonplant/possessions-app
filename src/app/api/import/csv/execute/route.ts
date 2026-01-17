import { NextResponse } from 'next/server';
import { withAuth, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';
import { ColumnMapping } from '@/services/csv-import';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

interface ExecuteRequest {
  mappings: ColumnMapping[];
}

/**
 * POST /api/import/csv/execute - Execute CSV import with mappings
 *
 * Accepts:
 * - CSV file (multipart form data)
 * - mappings (JSON string) - Column mappings from user
 *
 * Returns:
 * - Import summary with success/error counts
 * - Details for each row imported
 */
export const POST = withAuth(async (request, { userId }) => {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const mappingsJson = formData.get('mappings') as string;

    if (!file) {
      return ApiError.badRequest('No file provided');
    }

    if (!mappingsJson) {
      return ApiError.badRequest('No column mappings provided');
    }

    // Parse mappings
    let mappings: ColumnMapping[];
    try {
      const parsed: ExecuteRequest = JSON.parse(mappingsJson);
      mappings = parsed.mappings;
    } catch {
      return ApiError.badRequest('Invalid mappings format');
    }

    // Validate file type
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      return NextResponse.json(
        {
          error: 'Invalid file type. Please upload a CSV file.',
          code: 'INVALID_FILE_TYPE',
        },
        { status: 400 }
      );
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      const maxSizeMB = Math.round(MAX_FILE_SIZE / 1024 / 1024);
      return NextResponse.json(
        {
          error: `File too large. Maximum size is ${maxSizeMB}MB`,
          code: 'FILE_TOO_LARGE',
          maxSizeBytes: MAX_FILE_SIZE,
          maxSizeMB,
        },
        { status: 400 }
      );
    }

    // Validate that at least 'name' is mapped
    const nameMapped = mappings.some((m) => m.itemField === 'name');
    if (!nameMapped) {
      return NextResponse.json(
        {
          error: 'Name field must be mapped. Please map a column to the Name field.',
          code: 'MISSING_NAME_MAPPING',
        },
        { status: 400 }
      );
    }

    // Read file content
    const content = await file.text();

    const factory = ServiceFactory.getInstance();
    const importService = factory.getCSVImportService();

    // Parse CSV
    const { rows, errors } = importService.parseCSV(content);

    if (errors.length > 0) {
      return NextResponse.json(
        {
          error: errors[0],
          code: 'CSV_PARSE_ERROR',
          errors,
        },
        { status: 400 }
      );
    }

    // Execute import
    const summary = await importService.importItems(userId, rows, mappings);

    return NextResponse.json({
      data: summary,
    });
  } catch (error) {
    logError(error, {
      userId,
      route: '/api/import/csv/execute',
      userAction: 'executeImport',
    });
    return NextResponse.json({ error: 'Failed to import CSV file' }, { status: 500 });
  }
});

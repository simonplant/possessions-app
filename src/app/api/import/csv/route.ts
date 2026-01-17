import { NextResponse } from 'next/server';
import { withAuth, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

/**
 * POST /api/import/csv - Parse CSV and return preview
 *
 * Accepts a CSV file and returns:
 * - Detected headers
 * - Suggested column mappings
 * - Preview of first 10 rows
 *
 * This is the first step of the import process.
 * After user confirms mappings, call POST /api/import/csv/execute
 */
export const POST = withAuth(async (request, { userId }) => {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return ApiError.badRequest('No file provided');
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

    // Read file content
    const content = await file.text();

    const factory = ServiceFactory.getInstance();
    const importService = factory.getCSVImportService();

    // Validate CSV structure
    const validation = importService.validateCSV(content);
    if (!validation.valid) {
      return NextResponse.json(
        {
          error: validation.error,
          code: 'INVALID_CSV',
        },
        { status: 400 }
      );
    }

    // Parse CSV
    const { headers, rows, errors } = importService.parseCSV(content);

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

    // Suggest column mappings
    const suggestedMappings = importService.suggestMappings(headers);

    // Generate preview
    const preview = importService.generatePreview(rows, suggestedMappings, 10);

    return NextResponse.json({
      data: {
        headers,
        suggestedMappings,
        preview,
        totalRows: rows.length,
        fileName: file.name,
      },
    });
  } catch (error) {
    logError(error, {
      userId,
      route: '/api/import/csv',
      userAction: 'parseCSV',
    });
    return NextResponse.json({ error: 'Failed to parse CSV file' }, { status: 500 });
  }
});

import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import {
  ItemCorrectionService,
  ItemCorrectionError,
  EditConflictError,
} from '@/services/correction';
import { withAuth, parseJsonBody } from '@/lib/api';

const correctionService = new ItemCorrectionService(db);

type RouteParams = { id: string };

/**
 * PATCH /api/items/[id]/correct
 *
 * Correct (update) an item with partial data
 *
 * Request body:
 * {
 *   data: { name?: string, description?: string, category?: string, ... },
 *   expectedUpdatedAt?: string (ISO date for conflict detection)
 * }
 *
 * Response:
 * {
 *   item: { ... },
 *   changes: [{ field: string, oldValue: any, newValue: any }],
 *   historyId: string,
 *   canUndo: boolean,
 *   undoExpiresAt: string (ISO date)
 * }
 */
export const PATCH = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<{
    data: Record<string, unknown>;
    expectedUpdatedAt?: string;
  }>(request);

  if (!parsed.success) return parsed.response;

  const { data, expectedUpdatedAt } = parsed.data;

  if (!data || typeof data !== 'object') {
    return NextResponse.json(
      {
        error: 'Invalid input',
        errors: [{ field: 'data', message: 'Data object is required' }],
      },
      { status: 400 }
    );
  }

  try {
    const result = await correctionService.correctItem({
      itemId: params!.id,
      userId,
      data,
      expectedUpdatedAt: expectedUpdatedAt ? new Date(expectedUpdatedAt) : undefined,
    });

    return NextResponse.json({
      item: result.item,
      changes: result.changes,
      historyId: result.historyId,
      canUndo: result.canUndo,
      undoExpiresAt: result.undoExpiresAt.toISOString(),
    });
  } catch (error) {
    if (error instanceof ItemCorrectionError) {
      return NextResponse.json(
        {
          error: error.message,
          errors: error.errors,
        },
        { status: 400 }
      );
    }

    if (error instanceof EditConflictError) {
      return NextResponse.json(
        {
          error: error.message,
          conflict: true,
          serverUpdatedAt: error.serverUpdatedAt.toISOString(),
        },
        { status: 409 }
      );
    }

    throw error;
  }
});

/**
 * GET /api/items/[id]/correct
 *
 * Get editable fields and current updatedAt for conflict detection
 *
 * Response:
 * {
 *   fields: { name: string, description?: string, ... },
 *   updatedAt: string (ISO date)
 * }
 */
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const fields = await correctionService.getEditableFields(params!.id, userId);

  if (!fields) {
    return NextResponse.json({ error: 'Item not found' }, { status: 404 });
  }

  const updatedAt = await correctionService.getItemUpdatedAt(params!.id, userId);

  return NextResponse.json({
    fields,
    updatedAt: updatedAt?.toISOString() ?? null,
  });
});

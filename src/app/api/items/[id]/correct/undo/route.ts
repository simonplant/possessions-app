import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import {
  ItemCorrectionService,
  ItemCorrectionError,
  UndoExpiredError,
} from '@/services/correction';
import { withAuth, parseJsonBody } from '@/lib/api';

const correctionService = new ItemCorrectionService(db);

type RouteParams = { id: string };

/**
 * POST /api/items/[id]/correct/undo
 *
 * Undo a recent correction within 30-second window
 *
 * Request body:
 * {
 *   historyId: string (from correction response)
 * }
 *
 * Response:
 * {
 *   item: { ... },
 *   changes: [{ field: string, oldValue: any, newValue: any }],
 *   historyId: string,
 *   undone: true
 * }
 */
export const POST = withAuth<RouteParams>(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    historyId: string;
  }>(request);

  if (!parsed.success) return parsed.response;

  const { historyId } = parsed.data;

  if (!historyId || typeof historyId !== 'string') {
    return NextResponse.json(
      {
        error: 'Invalid input',
        errors: [{ field: 'historyId', message: 'History ID is required' }],
      },
      { status: 400 }
    );
  }

  try {
    const result = await correctionService.undoCorrection({
      historyId,
      userId,
    });

    if (!result) {
      return NextResponse.json(
        {
          error: 'Undo failed',
          errors: [{ field: 'historyId', message: 'Could not undo correction' }],
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      item: result.item,
      changes: result.changes,
      historyId: result.historyId,
      undone: true,
    });
  } catch (error) {
    if (error instanceof UndoExpiredError) {
      return NextResponse.json(
        {
          error: error.message,
          expired: true,
        },
        { status: 410 } // 410 Gone - resource is no longer available
      );
    }

    if (error instanceof ItemCorrectionError) {
      return NextResponse.json(
        {
          error: error.message,
          errors: error.errors,
        },
        { status: 400 }
      );
    }

    throw error;
  }
});

/**
 * GET /api/items/[id]/correct/undo
 *
 * Check if an undo is still available for a given history ID
 *
 * Query params:
 * - historyId: string
 *
 * Response:
 * {
 *   canUndo: boolean,
 *   expiresAt?: string (ISO date)
 * }
 */
export const GET = withAuth<RouteParams>(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const historyId = searchParams.get('historyId');

  if (!historyId) {
    return NextResponse.json(
      {
        error: 'Missing historyId query parameter',
      },
      { status: 400 }
    );
  }

  const canUndo = correctionService.canUndo(historyId, userId);
  const expiresAt = correctionService.getUndoExpiration(historyId, userId);

  return NextResponse.json({
    canUndo,
    expiresAt: expiresAt?.toISOString() ?? null,
  });
});

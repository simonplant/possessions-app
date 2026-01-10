import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/undo/last
 * Get the most recent undoable operation for the current user
 */
export const GET = withAuth(async (_request: NextRequest, { userId }) => {
  const undoService = ServiceFactory.getInstance().getUndoService();

  const operation = await undoService.getLastOperation(userId);

  if (!operation) {
    return NextResponse.json({
      operation: null,
      message: 'No undoable operations available',
    });
  }

  const { canUndo, reason } = undoService.canUndo(operation);

  return NextResponse.json({
    operation: {
      id: operation.id,
      operationType: operation.operationType,
      primaryEntityType: operation.primaryEntityType,
      primaryEntityId: operation.primaryEntityId,
      description: operation.description,
      createdAt: operation.createdAt,
      expiresAt: operation.expiresAt,
      metadata: operation.metadata,
    },
    canUndo,
    reason: canUndo ? undefined : reason,
    timeRemaining: Math.max(0, operation.expiresAt.getTime() - Date.now()),
  });
});

import { NextRequest, NextResponse } from 'next/server';
import { withAuth, ApiError, parseJsonBody } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';

interface UndoRequest {
  operationId: string;
}

/**
 * POST /api/undo/execute
 * Execute an undo operation by ID
 */
export const POST = withAuth(async (request: NextRequest, { userId }) => {
  const bodyResult = await parseJsonBody<UndoRequest>(request);
  if (!bodyResult.success) {
    return bodyResult.response;
  }

  const { operationId } = bodyResult.data;
  if (!operationId) {
    return ApiError.badRequest('operationId is required');
  }

  const undoService = ServiceFactory.getInstance().getUndoService();

  // Get the operation and verify ownership
  const operation = await undoService.getOperation(operationId);
  if (!operation) {
    return ApiError.notFound('Undo operation');
  }

  if (operation.userId !== userId) {
    // Return 404 instead of 403 for security (prevents enumeration)
    return ApiError.notFound('Undo operation');
  }

  // Check if operation can be undone
  const { canUndo, reason } = undoService.canUndo(operation);
  if (!canUndo) {
    return NextResponse.json({ error: reason, code: 'UNDO_NOT_AVAILABLE' }, { status: 400 });
  }

  // Execute the undo
  const result = await undoService.undoOperation(operationId, userId);

  if (!result.success) {
    return NextResponse.json({ error: result.error, code: 'UNDO_FAILED' }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    message: 'Operation undone successfully',
    restoredEntities: result.restoredEntities?.length || 0,
    operationType: operation.operationType,
    description: operation.description,
  });
});

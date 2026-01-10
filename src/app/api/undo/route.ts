import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/undo
 * Get all pending (undoable) operations for the current user
 */
export const GET = withAuth(async (_request: NextRequest, { userId }) => {
  const undoService = ServiceFactory.getInstance().getUndoService();

  const operations = await undoService.getPendingOperations(userId);

  return NextResponse.json({
    operations: operations.map((op) => ({
      id: op.id,
      operationType: op.operationType,
      primaryEntityType: op.primaryEntityType,
      primaryEntityId: op.primaryEntityId,
      description: op.description,
      createdAt: op.createdAt,
      expiresAt: op.expiresAt,
      metadata: op.metadata,
    })),
    count: operations.length,
  });
});

/**
 * DELETE /api/undo
 * Prune expired operations (admin/system use)
 * This should typically be called by a cron job
 */
export const DELETE = withAuth(async (_request: NextRequest, { userId }) => {
  const undoService = ServiceFactory.getInstance().getUndoService();

  // Prune expired operations
  const prunedCount = await undoService.pruneExpiredOperations();

  return NextResponse.json({
    message: 'Expired operations pruned',
    prunedCount,
    userId, // For audit logging
  });
});

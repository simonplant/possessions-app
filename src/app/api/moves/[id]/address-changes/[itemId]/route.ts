import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const addressChangeService = factory.getAddressChangeChecklistService();
const movingService = factory.getMovingService();

type RouteParams = { id: string; itemId: string };

/**
 * PUT /api/moves/[id]/address-changes/[itemId] - Update a checklist item
 *
 * Body:
 * - isCompleted: boolean - Completion status
 * - notes: string - Notes for the item
 */
export const PUT = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{ isCompleted?: boolean; notes?: string }>(request);
  if (!parsed.success) return parsed.response;

  const { isCompleted, notes } = parsed.data;

  const result = await addressChangeService.updateItem(params!.id, params!.itemId, userId, {
    isCompleted,
    notes,
  });

  if (!result.success) {
    return NextResponse.json({ error: 'Failed to update item' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
});

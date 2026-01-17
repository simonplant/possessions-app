import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const checklistService = factory.getMoveDayChecklistService();
const movingService = factory.getMovingService();

type RouteParams = { id: string; itemId: string };

/**
 * PUT /api/moves/[id]/checklist/[itemId] - Update a checklist item completion status
 *
 * Body:
 * - isCompleted: boolean
 */
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{ isCompleted: boolean }>(request);
  if (!parsed.success) return parsed.response;

  const { isCompleted } = parsed.data;
  const itemId = params!.itemId;

  if (isCompleted) {
    const result = await checklistService.completeItem(params!.id, itemId, userId);
    if (!result.success) {
      return NextResponse.json({ error: 'Failed to complete item' }, { status: 400 });
    }

    // Also save state for non-task items
    if (!itemId.startsWith('task-')) {
      const state = await checklistService.getChecklistState(params!.id, userId);
      const completedIds = state?.completedItemIds || [];
      if (!completedIds.includes(itemId)) {
        completedIds.push(itemId);
        await checklistService.saveChecklistState(params!.id, userId, completedIds);
      }
    }

    return NextResponse.json({ data: { itemId, isCompleted: true } });
  } else {
    const result = await checklistService.uncompleteItem(params!.id, itemId, userId);
    if (!result.success) {
      return NextResponse.json({ error: 'Failed to uncomplete item' }, { status: 400 });
    }

    // Also update state for non-task items
    if (!itemId.startsWith('task-')) {
      const state = await checklistService.getChecklistState(params!.id, userId);
      const completedIds = (state?.completedItemIds || []).filter((id) => id !== itemId);
      await checklistService.saveChecklistState(params!.id, userId, completedIds);
    }

    return NextResponse.json({ data: { itemId, isCompleted: false } });
  }
});

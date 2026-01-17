import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const checklistService = factory.getMoveDayChecklistService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

/**
 * GET /api/moves/[id]/checklist - Get the move day checklist for a project
 *
 * Query params:
 * - page: Page number (default: 1)
 * - limit: Items per page (default: 50)
 * - withState: Include saved completion state (default: true)
 */
export const GET = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const { searchParams } = new URL(request.url);
  const page = parseInt(searchParams.get('page') || '1', 10);
  const limit = parseInt(searchParams.get('limit') || '50', 10);
  const withState = searchParams.get('withState') !== 'false';

  let checklist = await checklistService.generateChecklist(params!.id, userId, { page, limit });

  // Apply saved state if requested
  if (withState) {
    checklist = (await checklistService.applyChecklistState(
      checklist,
      userId
    )) as typeof checklist;
  }

  return NextResponse.json({ data: checklist });
});

/**
 * POST /api/moves/[id]/checklist - Save checklist state
 *
 * Body:
 * - completedItemIds: string[] - IDs of completed items
 */
export const POST = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{ completedItemIds: string[] }>(request);
  if (!parsed.success) return parsed.response;

  const { completedItemIds } = parsed.data;

  if (!Array.isArray(completedItemIds)) {
    return NextResponse.json({ error: 'completedItemIds must be an array' }, { status: 400 });
  }

  const success = await checklistService.saveChecklistState(params!.id, userId, completedItemIds);

  if (!success) {
    return NextResponse.json({ error: 'Failed to save checklist state' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
});
